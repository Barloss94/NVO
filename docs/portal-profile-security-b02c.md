# B02c – Profielfoto en testsessies

- De persoonlijke foto is vrijwillig en uitsluitend zichtbaar voor de
  eigen synthetische medewerker-/coördinatoridentiteit. Initialen zijn de
  standaard. Het originele bestand wordt nooit verstuurd. JPG, PNG en WebP
  worden lokaal gedecodeerd, vierkant uitgesneden en omgezet in precies
  96 × 96 RGB-pixels. De server accepteert slechts de vaste base64-vorm;
  geen bestanden, metadata, URI of script. Verwijderen gebruikt dezelfde CAS.
- Sessies blijven gebonden aan de bestaande ouderlogin én testidentiteit.
  Een ondertekend willekeurig sessie-ID verwijst naar een afgeschermde
  tabel. Iedere scoped aanvraag controleert de actieve sessie server-side.
  Alleen de eigen virtuele sessies zijn zichtbaar en andere eigen virtuele
  sessies zijn individueel intrekbaar. Dezelfde sessie kan vóór verlopen
  worden verlengd; een ingetrokken/verlopen token kan niet worden verlengd.
  Een expliciete nieuwe selectie is wél mogelijk zolang de ouderlogin
  bevoegd en geldig is. Reguliere ouderlogin en passkeys veranderen niet.
- Het register bevat alleen eigenaar, virtuele identiteit, willekeurig
  sessie-ID en tijdstippen, geen Auth-token, apparaatnaam, IP of locatie.
  Verlopen sessies worden bij een nieuwe selectie van dezelfde eigenaar
  opgeruimd. Ingetrokken sessies blijven tot hun vervaltijd geblokkeerd.
  Er is geen achtergrondtaak voor het opruimen van inactieve eigenaren.
- Passkeys en e-mailherstel voor individuele echte personeelsaccounts
  volgen pas bij de productie-inrichting. Geen echte mails, wachtwoorden,
  extra echte accounts of wijzigingen aan bestaande Supabase Auth-sessies.
- Invoering: eerst kandidaat en CI verifiëren, daarna geïsoleerde
  SQL-migratie toepassen en privileges/RLS controleren; vervolgens pas
  de nieuwe test-Edge publiceren en de testwebsite vrijgeven.
  Terugdraaien kan via de featureflag en vorige Edge-/frontendreleases,
  zonder bestaande testprofielen te overschrijven.
