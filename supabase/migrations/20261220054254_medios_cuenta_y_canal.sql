-- Medios que pagan desde una cuenta (débito, saldo de una billetera, transferencia) y el canal del pago.
--
-- Un medio de débito o de saldo saca la plata de una cuenta de «Bancos y billeteras»: `cuenta_id` la nombra.
-- Una tarjeta de crédito no: va a su resumen, con su cierre.
--
-- MODO no es un medio ni una cuenta: es el canal por el que pagaste. La plata sale de la fuente real, que es
-- el medio (el débito de Santander o una tarjeta), y de ahí salen el mes de impacto y el saldo. El canal solo
-- sirve para reconocer el pago («Visa Santander con MODO»; el lector de mails de MODO lo va a usar).

alter table public.medios_de_pago
  add column cuenta_id uuid references public.cuentas (id) on delete set null,
  add constraint medios_de_pago_cuenta_no_credito check (tipo <> 'credito' or cuenta_id is null);

alter table public.movimientos
  add column canal text check (canal in ('modo'));

alter table public.planes_de_cuotas
  add column canal text check (canal in ('modo'));
