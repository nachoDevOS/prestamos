<!doctype html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <title>Contrato privado {{ $pawn->number }}</title>
    <style>
        @page { margin: 21pt 45pt 54pt; }
        body { margin: 0; color: #000; font: 11pt/1.16 Helvetica, sans-serif; }
        .watermark { position: fixed; top: 226pt; left: 145pt; width: 215pt; height: 215pt; z-index: -1; }
        .mast { position: relative; height: 73pt; }
        .brand { position: absolute; left: -21pt; top: 5pt; width: 63pt; }
        .reference { position: absolute; right: -24pt; top: -5pt; width: 72pt; text-align: center; font-size: 10.5pt; font-weight: bold; }
        .reference img { width: 70pt; margin-bottom: -7pt; }
        h1 { font: bold 13pt Helvetica, sans-serif; margin: 3pt 0 11pt; text-align: center; }
        p { margin: 0 0 8pt; text-align: justify; word-wrap: break-word; }
        .keep { page-break-after: avoid; }
        table { width: 100%; border-collapse: collapse; table-layout: fixed; }
        td { vertical-align: middle; word-wrap: break-word; }
        .items { margin: 1pt 0 9pt; font: 10pt/1.16 Helvetica, sans-serif; }
        .items td { padding: 5pt 0; }
        .items .photo { width: 14%; text-align: center; }
        .photo img { max-width: 56pt; max-height: 46pt; }
        .index { font-size: 11pt; color: #555; }
        .summary { margin-bottom: 9pt; font-size: 9pt; }
        .sign { page-break-inside: avoid; }
        .date { text-align: right; margin-top: 10pt; }
        .sign td { vertical-align: top; text-align: center; padding: 78pt 0 0; font-size: 10pt; }
        .line { border-top: 1pt dotted #222; width: 145pt; margin: auto; height: 4pt; }
        .historical { font-size: 9pt; text-align: center; }
        footer { position: fixed; bottom: -32pt; font: 7.5pt/1.2 Helvetica, sans-serif; color: #555; width: 393pt; }
    </style>
</head>
<body>
@php
    $money = static fn (string $amount): string => \App\Support\Money::format(\App\Support\Money::cents($amount));
    $percent = static fn (string $rate): string => str_replace('.', ',', rtrim(rtrim(number_format($rate, 4, '.', ''), '0'), '.')).'%';
    $emblem = static fn (bool $watermark): string => 'data:image/svg+xml;base64,'.base64_encode(view('pawns.emblem', compact('watermark'))->render());
    $literal = \App\Support\Money::literal(\App\Support\Money::cents($pawn->principal));
    $responsible = $pawn->approvedBy?->name ?? $pawn->registeredBy?->name;
    $customer = $pawn->customer;
    $contact = implode(' · ', array_filter([$company['name'], $company['branch'], $company['address'], $company['phone']]));
@endphp
<img class="watermark" src="{{ $emblem(true) }}" alt="">
<footer>
    {{ $pawn->number }} &nbsp; · &nbsp; {{ $pawn->code }} &nbsp; · &nbsp; {{ $reconstructed ? 'Reconstruido' : 'Emitido' }} el {{ today()->format('d/m/Y') }}<br>
    {{ $contact }}
</footer>
<div class="mast">
    <img class="brand" src="{{ $emblem(false) }}" alt="">
    <div class="reference"><img src="{{ $qr }}" alt="Código del empeño"><div>{{ $pawn->number }}</div></div>
</div>
<h1>CONTRATO PRIVADO</h1>
@if($reconstructed)
    <p class="historical"><b>Reconstrucción histórica.</b> Emitida con los datos disponibles. No acredita la firma del contrato original.</p>
@endif
<p>Conste por el presente documento privado de préstamo con garantía prendaria que <b>{{ mb_strtoupper($company['name']) }}</b>@if($company['branch']), {{ $company['branch'] }}@endif<span>@if($responsible), por intermedio de <b>{{ mb_strtoupper($responsible) }}</b>@endif</span>,
    en adelante <b>EL ACREEDOR</b>, y <b>{{ mb_strtoupper($customer->full_name) }}</b>, con <b>C.I. {{ $customer->document }}</b>@if($customer->address ?? null), con domicilio en <b>{{ $customer->address }}</b>@endif<span>@if($customer->full_phone), teléfono {{ $customer->full_phone }}@endif</span>,
    en adelante <b>EL DEUDOR</b>, suscriben este contrato de acuerdo con las siguientes cláusulas.</p>

<p class="keep"><b>PRIMERA.- EL DEUDOR</b> entrega al <b>ACREEDOR</b> en garantía del préstamo y para su custodia los bienes que se detallan a continuación.</p>
<table class="items">
    @foreach($pawn->items as $item)
        <tr>
            <td class="photo">
                @if($photos[$item->id])
                    <img src="{{ $photos[$item->id] }}" alt="Foto de la prenda">
                @elseif(count($pawn->items) > 1)
                    <b class="index">{{ str_pad((string) $loop->iteration, 2, '0', STR_PAD_LEFT) }}</b>
                @endif
            </td>
            <td>
                <b>{{ $item->quantity }} × {{ $item->description }}</b> · {{ $item->category?->name }}
                @if($item->weight_grams) · {{ str_replace('.', ',', $item->weight_grams) }} g @endif
                @if($item->karat) · {{ $item->karat }} K @endif
                @if($item->silver_purity) · Ley {{ $item->silver_purity }} @endif
                @if($item->features)
                    <br>@foreach($item->features as $key => $value)<b>{{ $key }}</b> {{ $value }} &nbsp; @endforeach
                @endif
                <br><b>Avalúo</b> {{ $money($item->appraised_value) }}
                @if($item->loan_amount !== null) &nbsp; <b>Préstamo</b> {{ $money($item->loan_amount) }} @endif
                @if($item->monthly_interest_rate !== null) &nbsp; <b>Tasa mensual</b> {{ $percent($item->monthly_interest_rate) }} @endif
                @if($item->photo && !$photos[$item->id])<br>Foto histórica no disponible @endif
            </td>
        </tr>
    @endforeach
</table>
@if(count($pawn->items) > 1)
    <p class="summary"><b>Avalúo total de las prendas</b> &nbsp; {{ $money($pawn->appraised_total) }}</p>
@endif
<p><b>SEGUNDA.- EL ACREEDOR</b> otorga al <b>DEUDOR</b> un préstamo de <b>{{ $money($pawn->principal) }}@if($literal) ({{ mb_strtoupper($literal) }})@endif</b>,
    a una tasa mensual del <b>{{ $percent($pawn->monthly_interest_rate) }}</b> sobre el capital pendiente. El interés mensual inicial es de <b>{{ $monthly }}</b>.
    Cada mes iniciado se cobra completo. El primer período empieza al día siguiente del desembolso. Cada corte conserva el día del desembolso o, si ese día no existe, se ajusta al último día de ese mes. El siguiente período comienza al día siguiente del corte.</p>
<p><b>TERCERA.- EL DEUDOR</b> se compromete a devolver el capital y los intereses en el plazo de <b>{{ $pawn->term_months }} {{ $pawn->term_months === 1 ? 'mes' : 'meses' }}</b>
    desde el <b>{{ $pawn->disbursed_at->format('d/m/Y') }}</b>, con vencimiento inicial el <b>{{ $due->format('d/m/Y') }}</b>. Los pagos cubren primero los meses más antiguos y se admiten adelantos. El vencimiento se prorroga hasta el corte siguiente al último mes pagado si este corte es posterior al vencimiento vigente.</p>
<p>Una vez cubiertos los intereses pendientes, <b>EL DEUDOR</b> podrá amortizar capital. El nuevo saldo se aplica a períodos futuros y se respetan los intereses ya generados o adelantados.
    Al cancelar el saldo de capital y los intereses pendientes, <b>EL ACREEDOR</b> devolverá todas las prendas juntas. El interés mínimo total para el rescate equivale a un mes, incluso el día del desembolso.</p>
<p>Vencido el plazo, se conceden <b>{{ $pawn->grace_days }} {{ $pawn->grace_days === 1 ? 'día' : 'días' }} de gracia</b> durante los cuales se siguen generando intereses. Si la deuda persiste al concluir ese período, <b>EL ACREEDOR</b> podrá iniciar la adjudicación conforme a la normativa aplicable.</p>
<div class="sign">
    <p><b>CUARTA.-</b> Ambas partes expresan su conformidad con las cláusulas del presente contrato y firman dos ejemplares del mismo tenor, uno para cada parte.</p>
    <p class="date">________________________, {{ $pawn->disbursed_at->locale('es')->translatedFormat('j \d\e F \d\e Y') }}</p>
    <table><tr>
        <td><div class="line"></div>{{ mb_strtoupper($customer->full_name) }}<br><b>DEUDOR<br>C.I. {{ $customer->document }}</b></td>
        <td><div class="line"></div>{{ mb_strtoupper($responsible ?? $company['name']) }}<br><b>ACREEDOR</b><br>{{ $company['name'] }}</td>
    </tr></table>
</div>
</body>
</html>
