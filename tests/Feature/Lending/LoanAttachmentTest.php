<?php

namespace Tests\Feature\Lending;

use App\Models\Customer;
use App\Models\Loan;
use App\Models\LoanAttachment;
use App\Models\LoanProduct;
use App\Models\User;
use App\Services\LoanService;
use App\Support\PermissionCatalog;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

/**
 * Adjuntos de préstamos: alta con la solicitud, subida desde la ficha, acceso privado y baja lógica.
 * Correr solo estas: php artisan test --filter=LoanAttachmentTest
 */
class LoanAttachmentTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private FilesystemAdapter $disk;

    protected function setUp(): void
    {
        parent::setUp();
        $this->admin = User::factory()->withRole(PermissionCatalog::superAdmin())->create();
        $this->disk = Storage::fake(config('filesystems.default'));
    }

    private function requestedLoan(): Loan
    {
        $this->actingAs($this->admin);

        return app(LoanService::class)->request(Customer::factory()->create(), LoanProduct::factory()->create(), [
            'principal' => '1000',
            'installments' => 24,
        ]);
    }

    /** @param array<string, mixed> $overrides */
    private function requestData(Customer $customer, array $overrides = []): array
    {
        return [
            'customer' => $customer->code,
            'loan_product_id' => LoanProduct::factory()->create()->id,
            'principal' => 1000,
            'term_days' => 10,
            'loan_date' => '2026-12-07',
            'interest_rate' => 20,
            'frequency' => 'daily',
            'collection_weekdays' => [1, 2, 3, 4, 5, 6],
            ...$overrides,
        ];
    }

    public function test_the_request_saves_one_file_privately_in_the_system_disk(): void
    {
        $customer = Customer::factory()->create();

        $this->actingAs($this->admin)->post(route('admin.loans.store'), $this->requestData($customer, ['attachment' => UploadedFile::fake()->image('ci.jpg')]))
            ->assertRedirect()->assertSessionHasNoErrors();

        $loan = Loan::where('customer_id', $customer->id)->sole();
        $attachment = $loan->attachments()->sole();
        $this->assertSame('ci.jpg', $attachment->original_name);
        $this->assertSame('image/jpeg', $attachment->mime_type);
        $this->assertSame($this->admin->id, $attachment->registerUser_id);
        $this->assertSame(config('filesystems.default'), $attachment->disk);
        $this->disk->assertExists($attachment->path);
        $this->assertSame('private', $this->disk->getVisibility($attachment->path));

        $this->get(route('admin.loans.show', $loan))->assertInertia(fn (AssertableInertia $page) => $page
            ->has('attachments', 1)->where('attachments.0.original_name', 'ci.jpg')->where('attachments.0.is_image', true)
            ->missing('attachments.0.path'));
    }

    public function test_a_rejected_file_leaves_no_request_or_file_behind(): void
    {
        $customer = Customer::factory()->create();

        $this->actingAs($this->admin)
            ->post(route('admin.loans.store'), $this->requestData($customer, ['attachment' => UploadedFile::fake()->create('virus.exe', 10, 'application/x-msdownload')]))
            ->assertSessionHasErrors(['attachment' => 'Solo se aceptan fotos (JPG, PNG, WEBP) o PDF.']);

        $this->assertSame(0, Loan::count());
        $this->assertSame([], $this->disk->allFiles());
    }

    public function test_one_size_limit_from_the_environment_applies_to_photos_and_files(): void
    {
        config(['uploads.max_mb' => 1]);
        $loan = $this->requestedLoan();

        $this->post(route('admin.loans.attachments.store', $loan), ['attachment' => UploadedFile::fake()->create('grande.pdf', 1500, 'application/pdf')])
            ->assertSessionHasErrors(['attachment' => 'El archivo no puede pesar más de 1 MB.']);
        $this->post(route('admin.customers.store'), ['photo' => UploadedFile::fake()->image('cliente.jpg')->size(1500)])
            ->assertSessionHasErrors(['photo' => 'La foto no puede pesar más de 1 MB.']);
        $this->get(route('admin.loans.show', $loan))->assertInertia(fn (AssertableInertia $page) => $page->where('uploads', ['max_mb' => 1]));
    }

    public function test_the_file_is_served_only_through_its_own_loan_and_with_permission(): void
    {
        $loan = $this->requestedLoan();
        $this->post(route('admin.loans.attachments.store', $loan), ['attachment' => UploadedFile::fake()->create('boleta.pdf', 50, 'application/pdf')])
            ->assertSessionHasNoErrors();
        $attachment = $loan->attachments()->sole();

        $this->get(route('admin.loans.attachments.show', [$loan, $attachment]))
            ->assertOk()->assertHeader('Content-Type', 'application/pdf')->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->get(route('admin.loans.attachments.show', [$loan, $attachment, 'download' => 1]))
            ->assertOk()->assertDownload('boleta.pdf');
        $this->get(route('admin.loans.attachments.show', [$this->requestedLoan(), $attachment]))->assertNotFound();

        $collector = User::factory()->withRole('Cobrador')->create();
        $this->actingAs($collector)->get(route('admin.loans.attachments.show', [$loan, $attachment]))->assertOk();
        $this->actingAs($collector)->delete(route('admin.loans.attachments.destroy', [$loan, $attachment]))->assertForbidden();
        $this->actingAs($collector)->post(route('admin.loans.attachments.store', $loan), ['attachment' => UploadedFile::fake()->image('otra.png')])
            ->assertForbidden();
    }

    public function test_removing_is_a_soft_delete_that_keeps_the_file_and_frees_room(): void
    {
        $loan = $this->requestedLoan();
        foreach (range(1, LoanAttachment::MAX_PER_LOAN) as $n) {
            $this->post(route('admin.loans.attachments.store', $loan), ['attachment' => UploadedFile::fake()->image("foto-{$n}.jpg")])->assertSessionHasNoErrors();
        }
        $this->post(route('admin.loans.attachments.store', $loan), ['attachment' => UploadedFile::fake()->image('extra.jpg')])->assertSessionHasErrors('attachment');
        $this->assertSame(LoanAttachment::MAX_PER_LOAN, $loan->attachments()->count());

        $attachment = $loan->attachments()->reorder('id')->first();
        $this->delete(route('admin.loans.attachments.destroy', [$loan, $attachment]))->assertSessionHasNoErrors()->assertSessionHas('success');

        $this->assertSoftDeleted('loan_attachments', ['id' => $attachment->id, 'deleteUser_id' => $this->admin->id]);
        $this->disk->assertExists($attachment->path);
        $this->get(route('admin.loans.attachments.show', [$loan, $attachment]))->assertNotFound();
        $this->post(route('admin.loans.attachments.store', $loan), ['attachment' => UploadedFile::fake()->image('extra.jpg')])->assertSessionHasNoErrors();
    }
}
