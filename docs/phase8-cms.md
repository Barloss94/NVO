# Fase 8 – eigen NVO CMS, ontwikkelincrement 1

Goedgekeurde keuzes: eigen CMS op bestaande NVO Supabase; Astro/React; uitsluitend GitHub Pages voor websiteproef; definitief nederlandseverkeersondersteuning.nl (beheersubdomein). Geen extra leveranciersaccounts. Passkeys primair, wachtwoord en e-mailcode als fallback. Geen productiegebruik vóór acceptatie.

## Gereed in deze branch
- `cms/db/phase8-foundation.sql` en `phase8-auth.sql`: negen CMS-tabellen, private media-bucket, uitsluitend service-side toegankelijke database, versie- en beoordelings-RPCs, audit, sessies en WebAuthn-opslag. Beide migrations toegepast op het bestaande NVO-project. Geen echte gebruikers aangemaakt.
- `src/pages/beheer/`: aparte oefenmodus op GitHub Pages (geen gegevensverkeer of duurzame opslag), productiebeheer uitsluitend bij afzonderlijke beheerbuild. Nederlandstalige formulieren en conceptworkflow.
- `cms/server/`: lokale HTTP-backend met voorbereide password+e-mail en passkey-verificatie (SimpleWebAuthn), sessielimieten, content-API en private afbeeldingsverwerking. Nog niet online gezet of end-to-end geaccepteerd. Geen productiepublicatieroute.
- `cms/tests/`: model, sessie- en beeldtests.

## Beveiligde inrichting nodig vóór gebruik
1. Definitieve site, beheerhost met HTTPS, reverse proxy, serverproces op loopback `127.0.0.1:8788`. Geen aparte leverancier nodig. De host dient adminbestanden en proxy't uitsluitend `/api/cms/` naar het proces.
2. Servervariabelen (`NVO_CMS_ENABLED=true` pas na acceptatie): `CMS_ORIGIN=https://beheer.nederlandseverkeersondersteuning.nl`, `CMS_RP_ID=beheer.nederlandseverkeersondersteuning.nl`, `CMS_OTP_SECRET` minimaal 32 willekeurige bytes, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_PUBLISHABLE_KEY`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`. Gebruik de bestaande zakelijke mailvoorziening indien geschikt. Nooit secrets in GitHub of Astro-clientcode.
3. Afzonderlijke adminbuild: `NVO_CMS_ADMIN_BUILD=true npm run build` (niet `NVO_PAGES_DEMO`). Start met `node cms/server/index.mjs`. De beheeromgeving mag niet zonder aparte beveiliging naar de publieke site worden gekopieerd. Zorg voor server-side logging, proxy requestlimieten, persistente throttling, health checks en back-ups. De huidige throttling is lokaal en niet productierijp.
4. Accountinrichting: geen openbare registratie. Een technisch beheerder maakt via Supabase Auth een bevestigd account op uitnodiging en activeert de CMS-membership; initiële passkeyregistratie alleen tijdens een expliciet beperkte onboardingperiode (`enroll_until`). Bouw en test de daadwerkelijke uitnodigings-/herstel- en beheerrechtenprocessen. Geen echte medewerkersaccounts zolang het definitieve domein ontbreekt.
5. Test WebAuthn met echte apparaten én negatieve scenario’s, e-mailfallback, sessie-intrekking, rechten op elk endpoint, rate limiting, XSS/CSRF, file processing en de vierogenprocedure. Niet vertrouwen op alleen unit tests. Het CMS mag zolang deze controles ontbreken niet operationeel worden gemaakt.

## Volgende increments / nog niet afgerond
- Beheer van accounts, individuele bevoegdheden en gecontroleerde MFA-herstelprocedure; persistente throttling, audit van alle authenticatiehandelingen, hernieuwde passkey-verificatie en integrale beveiligingsacceptatie.
- Mediabibliotheek verder uitwerken (selectie en koppeling met albums/berichten), geverifieerde batch-upload en beeldvrijgave, afgeschermde preview en lokale gevalideerde exports; HEIC-test op doelhost.
- Projectkaartselectie, vaste pagina-inhoudsblokken (incl. bedrijfsgegevens), SEO, sluitingsdatum, echte Astro-previews met dezelfde componenten.
- Gecontroleerde immutable release-snapshot, statische Astro-contentkoppeling met lokale afbeeldingen, job queue/geplande publicatie en rollback; nooit concepten in een openbare branch, logs of artifact.
- Volledige browser-, toegankelijkheids-, performance-, security- en hersteltests en praktische gebruikstest. Geen echte inhoud of demodata in productie zonder toestemming.

## Controle database
De anonieme en normale authenticated-rollen hebben geen lees- of schrijfrechten op CMS-tabellen. De bucket is niet publiek; de twee workflow-functies kunnen uitsluitend door de server worden aangeroepen. Workflow is transactioneel beproefd met testaccounts, die via rollback niet bewaard zijn. Supabase advisor meldt bij deze bewust service-only tabellen RLS zonder toegangsbeleid (informatief). Een al aanwezige `rls_auto_enable` helper wordt door de advisor als publiek uitvoerbaar gemeld; deze is niet onderdeel van fase 8 en vereist afzonderlijke beoordeling vóór productie.

## Increment 2 – statische contentkoppeling (test)
- Een strikt gevalideerde lokale release-snapshot kan nieuwsberichten, vacatures en projecten met de bestaande Astro-componenten renderen. Toekomstig nieuws en gesloten vacatures worden niet in de actuele overzichten getoond. Projectlocaties krijgen geen fictieve kaartcoördinaten.
- Zonder snapshot blijft de bestaande demowebsite intact. Een snapshot wordt expliciet geweigerd in de GitHub Pages-demobuild.
- Unit- en integratiebuildtests gebruiken uitsluitend fictieve fixtures. Deze koppeling is nog geen productiepublicatie: de serverexport vanuit Supabase, beeldkoppeling, albums, bedrijfsgegevens en vaste webteksten, preview en gecontroleerde releases/rollback moeten nog worden gerealiseerd. De sollicitatieformulieren verzenden nog niets.
