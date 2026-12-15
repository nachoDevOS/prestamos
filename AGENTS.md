<laravel-boost-guidelines>
=== .ai/borrado-logico rules ===

# Farma360 — Regla del sistema: eliminación lógica y auditoría de registro

Nothing is ever physically deleted from the Farma360 database. Every delete is a soft delete (`deleted_at`).

## Required on every table

- Every new business table MUST call `$table->auditable();` in its `Schema::create` migration. The macro (defined in `App\Providers\AppServiceProvider::registerAuditableColumns`) adds:
  - `registerUser_id` — id of the user who created the record (nullable FK to `users`)
  - `registerRole` — role name of that user at creation time
  - `deleteUser_id` — id of the user who deleted the record (nullable FK to `users`)
  - `deleteRole` — role name of that user at deletion time
  - `deleted_at` — soft delete timestamp
- Keep these exact column names (camelCase with `_id`); do not rename them to snake_case.
- In a `down()` that removes them from an existing table, use `$table->dropAuditable();`.
- Only Laravel internal tables (cache, jobs, sessions, password_reset_tokens, migrations…) and pivot tables are exempt.

## Required on every model

- Every Eloquent model in `app/Models` MUST `use App\Models\Concerns\Auditable;` (it includes `SoftDeletes`). It fills `registerUser_id`/`registerRole` on create, `deleteUser_id`/`deleteRole` on delete, and clears them on restore.
- `php artisan make:model` and `make:migration --create` already include both via `stubs/`.
- Roles and permissions use `App\Models\Role` / `App\Models\Permission` (Spatie models extended with `Auditable`). Never import `Spatie\Permission\Models\*` directly.

## Forbidden

- `forceDelete()` (the trait throws `LogicException`), `DB::table(...)->delete()`, `truncate()`, raw SQL `DELETE`, or `cascadeOnDelete()` foreign keys that would remove business data.
- Mass deletes (`Model::where(...)->delete()`) skip the "who deleted" columns: delete record by record with `$model->delete()`.

## Keep in mind

- Soft-deleted rows still occupy `unique` values (e.g. `users.email`): keep `unique` validation rules counting trashed rows so the user gets a validation error instead of a DB error.
- Relations that must show history (e.g. who registered a record) should use `->withTrashed()`.
- `tests/Feature/SoftDeleteRuleTest.php` fails if a table lacks the columns or a model lacks the trait. Use `assertSoftDeleted()` in tests, never `assertModelMissing()` / `assertDatabaseMissing()` for deletes.

=== foundation rules ===

# Laravel Boost Guidelines

## Foundational Context

This application is a Laravel application running on PHP 8.3. Always use the APIs that match the installed major version of each package — do not assume a version.

Before relying on a package's API, confirm its installed version:
- PHP packages: run `composer show --direct` to list direct dependencies with versions, or `composer show <vendor/package>` for a single package.
- JS packages: check `package.json` for the installed versions.

## Conventions

- You must follow all existing code conventions used in this application. When creating or editing a file, check sibling files for the correct structure, approach, and naming.
- Use descriptive names for variables and methods. For example, `isRegisteredForDiscounts`, not `discount()`.
- Check for existing components to reuse before writing a new one.

## Verification Scripts

- Do not create verification scripts or tinker when tests cover that functionality and prove they work. Unit and feature tests are more important.

## Application Structure & Architecture

- Stick to existing directory structure; don't create new base folders without approval.
- Do not change the application's dependencies without approval.

## Frontend Bundling

- If a frontend change doesn't show in the UI or you get a "Unable to locate file in Vite manifest" error, run `npm run build` or ask the user to run `npm run dev` or `composer run dev`.

## Documentation Files

- You must only create documentation files if explicitly requested by the user.

=== boost rules ===

# Laravel Boost

## Project Rules

- This project contains committed, area-grouped rules in `.ai/rules` when that directory exists, including path-scoped framework guidelines under `.ai/rules/boost`. Before you enter plan mode or create/edit any file, you MUST first: open @.ai/rules/index.md (it maps file globs to rule files), read every rule file whose globs cover the path(s) in scope, and run `grep -rin 'keyword' .ai/rules` to catch what a path match alone misses. Do not write code until you have read and are following every matching rule. If `.ai/rules` does not exist, continue without it.

## Artisan

- Run Artisan commands directly via the command line (e.g., `php artisan route:list`). Use `php artisan list` to discover available commands and `php artisan [command] --help` to check parameters.
- Inspect routes with `php artisan route:list`. Filter with: `--method=GET`, `--name=users`, `--path=api`, `--except-vendor`, `--only-vendor`.
- Read configuration values using dot notation: `php artisan config:show app.name`, `php artisan config:show database.default`. Or read config files directly from the `config/` directory.

## Tinker

- Execute PHP in app context for debugging and testing code. Do not create models without user approval, prefer tests with factories instead. Prefer existing Artisan commands over custom tinker code.
- Always use single quotes to prevent shell expansion: `php artisan tinker --execute 'Your::code();'`
  - Double quotes for PHP strings inside: `php artisan tinker --execute 'User::where("active", true)->count();'`

=== php rules ===

# PHP

- Always use curly braces for control structures, even for single-line bodies.
- Use PHP 8 constructor property promotion: `public function __construct(public GitHub $github) { }`. Do not leave empty zero-parameter `__construct()` methods unless the constructor is private.
- Use explicit return type declarations and type hints for all method parameters: `function isAccessible(User $user, ?string $path = null): bool`
- Use TitleCase for Enum keys: `FavoritePerson`, `BestLake`, `Monthly`.
- Prefer PHPDoc blocks over inline comments. Only add inline comments for exceptionally complex logic.
- Use array shape type definitions in PHPDoc blocks.

=== deployments rules ===

# Deployment

- Laravel can be deployed using [Laravel Cloud](https://cloud.laravel.com/), which is the fastest way to deploy and scale production Laravel applications.

=== tests rules ===

# Test Enforcement

- Add or update tests for behavior and logic changes when a test provides meaningful regression coverage.
- Pure copy, styling, and layout-only changes do not require new or updated tests.
- When test coverage applies, run the affected tests and ensure they pass.
- Test the changed behavior and its important failure modes, but do not add tests beyond them.
- Read the `testing-best-practices` skill before writing tests.

=== inertia-laravel/core rules ===

# Inertia

- Inertia creates fully client-side rendered SPAs without modern SPA complexity, leveraging existing server-side patterns.
- Components live in `resources/js/pages` (unless specified in `vite.config.js`). Use `Inertia::render()` for server-side routing instead of Blade views.
- ALWAYS use `search-docs` tool for version-specific Inertia documentation and updated code examples.
- IMPORTANT: Activate `inertia-react-development` when working with Inertia client-side patterns.

# Inertia v2

- Use all Inertia features from v1 and v2. Check the documentation before making changes to ensure the correct approach.
- New features: deferred props, infinite scroll, merging props, polling, prefetching, once props, flash data.
- When using deferred props, add an empty state with a pulsing or animated skeleton.

=== laravel/core rules ===

# Do Things the Laravel Way

- Use `php artisan make:` commands to create new files (i.e. migrations, controllers, models, etc.). You can list available Artisan commands using `php artisan list` and check their parameters with `php artisan [command] --help`.
- If you're creating a generic PHP class, use `php artisan make:class`.
- Pass `--no-interaction` to all Artisan commands to ensure they work without user input. You should also pass the correct `--options` to ensure correct behavior.

### Model Creation

- When creating new models, create useful factories and seeders for them too. Ask the user if they need any other things, using `php artisan make:model --help` to check the available options.

## APIs & Eloquent Resources

- For APIs, default to using Eloquent API Resources and API versioning unless existing API routes do not, then you should follow existing application convention.

## URL Generation

- When generating links to other pages, prefer named routes and the `route()` function.

## Testing

- When creating models for tests, use the factories for the models. Check if the factory has custom states that can be used before manually setting up the model.
- Faker: Use methods such as `$this->faker->word()` or `fake()->randomDigit()`. Follow existing conventions whether to use `$this->faker` or `fake()`.
- When creating tests, make use of `php artisan make:test [options] {name}` to create a feature test, and pass `--unit` to create a unit test. Most tests should be feature tests.

=== laravel/v12 rules ===

# Laravel 12

- This project uses the streamlined Laravel 11+ structure: register middleware, exceptions, and routing in `bootstrap/app.php` and service providers in `bootstrap/providers.php`. There is no `app/Http/Kernel.php` or `app/Console/Kernel.php`, and commands in `app/Console/Commands/` auto-register.

## Database

- When modifying a column, the migration must include all of the attributes that were previously defined on the column. Otherwise, they will be dropped and lost.

- Laravel 12 allows limiting eagerly loaded records natively, without external packages: `$query->latest()->limit(10);`.

### Models

- Casts can and likely should be set in a `casts()` method on a model rather than the `$casts` property. Follow existing conventions from other models.

=== pint/core rules ===

# Laravel Pint Code Formatter

- If you have modified any PHP files, you must run `vendor/bin/pint --dirty --format agent` before finalizing changes to ensure your code matches the project's expected style.
- Do not run `vendor/bin/pint --test --format agent`, simply run `vendor/bin/pint --format agent` to fix any formatting issues.

=== phpunit/core rules ===

# PHPUnit

- This project uses PHPUnit. Create tests with `php artisan make:test --phpunit {name}`.
- Do not include the test suite directory in `{name}`. Use `SomeFeatureTest`, not `Feature/SomeFeatureTest`.
- Read the `testing-best-practices` skill for guidance on coverage, naming, structure, dependency isolation, and review.

## Running Tests

- Run the narrowest set of tests that covers the change. Pass a file path or `--filter=testName` to `php artisan test --compact`.
- Rerun a test after each change to it.
- Run `vendor/bin/phpunit` to call the test runner directly. It accepts the same file path and `--filter=testName` arguments.

=== inertia-react/core rules ===

# Inertia + React

- IMPORTANT: Activate `inertia-react-development` when working with Inertia React client-side patterns.

</laravel-boost-guidelines>

## Documentación continua

- Al comenzar una tarea, consultá [la bitácora](docs/bitacora.md) y los pendientes del módulo.
- Por pedido del usuario, documentá en español los cambios funcionales y técnicos en la misma entrega. Agregá la fecha local, el módulo, el comportamiento, los archivos relevantes, las verificaciones realizadas y los límites conocidos. Agrupá cambios relacionados y conservá el historial.
- Actualizá la guía correspondiente cuando cambie un patrón reutilizable. Registrá las decisiones abiertas en `docs/pendientes/` y enlazalas desde la bitácora. Marcá las resueltas cuando se verifiquen.
- Cada cambio actualiza también los planos del sistema en [GUIA.md](GUIA.md): el mapa de carpetas (§3) con controladores, servicios, páginas y pruebas nuevos; la tabla de roles (§8) si cambia `config/roles.php`; y la sección del flujo del módulo. Una entrega sin esos planos al día no está terminada.
- Usá ejemplos ficticios. Omití credenciales, datos personales y valores de configuración privados.

## Intereses de empeños

- Seguí la [regla de cortes mensuales](GUIA.md#11-interés-mensual-de-empeños). Calculá cada corte con `PawnInterestSchedule` desde el desembolso original. Ajustá solo el mes al que le faltan días.
- Conservá un período por empeño y número de mes. Solo el cobro vincula el recibo y mueve caja. Verificá los días 29, 30 y 31, febrero bisiesto y la equivalencia entre pagos juntos y separados.

## Contratos de empeño

- Conservá una [plantilla única](GUIA.md#12-contrato-único-de-empeño) para todas las categorías. El encabezado usa `APP_NAME`. Emití un solo PDF por empeño en la transacción de aprobación y conservá el archivo al reimprimir, cobrar o modificar datos. Identificá las reconstrucciones históricas.

## Empeños pendientes

- Seguí el [flujo de aprobación](GUIA.md#13-aprobación-de-empeños). Al registrar se genera el código. Solo el pendiente se edita o elimina lógicamente. Al aprobar, verificá la versión y la caja bajo bloqueo y registrá el desembolso, la custodia y el contrato en una transacción. Excluí los pendientes de intereses y reconstrucciones históricas.
