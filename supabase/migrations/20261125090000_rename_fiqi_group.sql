-- The organisation is now called Fiqi Group (formerly Fiqi Xirsi).
-- The name is read from org_settings by the footer, receipts, WhatsApp
-- messages and the portal, so the stored row is renamed as well as the default.

alter table public.org_settings alter column org_name set default 'Fiqi Group';

update public.org_settings
   set org_name = 'Fiqi Group', updated_at = now()
 where id = 1 and org_name = 'Fiqi Xirsi';

comment on table public.org_settings is
  'Xogta guud ee ururka (Fiqi Group) ee dadweynaha la tuso — hal saf oo keliya';
