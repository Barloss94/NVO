# B02b – Persoonlijke profielgegevens (test)
- Alleen bestaande synthetische medewerker-/coördinatoridentiteiten krijgen
  een personeelsprofiel. Hoofdbeheerder beoordeelt officiële verzoeken;
  planners en coördinatoren krijgen geen toegang tot privécontactgegevens
  of wijzigingsverzoeken van andere medewerkers. De virtuele beheer- en
  planneridentiteiten zijn geen aparte echte personeelsaccounts.
- Personeelsnummer en indiensttreding zijn expliciete oefenfixtures;
  inzetfuncties en contracturen komen uit de bestaande serverplanning,
  alleen-lezen, zonder automatisch personeel of contracten te wijzigen.
- Roepnaam en privételefoon zijn direct door de medewerker te wijzigen.
  Officiële naam, geboortedatum en woonadres veranderen pas na goedkeuring
  door management. Openstaand verzoek per veld; medewerker kan intrekken;
  management kan gemotiveerd goed- of afkeuren. Historie per identiteit,
  management ontvangt uitsluitend de noodzakelijke verzoekgegevens.
- E-mail is uitsluitend een **contactadres**, geen inlogadres. In de proef
  alleen .invalid-adressen, veilig gegenereerde zescijferige oefencode,
  tien minuten geldig, maximaal vijf pogingen, rate limit. De code wordt
  in het eigen profiel getoond (expliciete simulatie, geen bewijs van
  werkelijk e-mailbezit). Geen echte e-mail wordt verzonden. Een nieuwe
  aanvraag laat het bestaande adres intact tot bevestiging. Verwijderen
  is mogelijk. Productie-e-mailverificatie en herstel van echte accounts
  volgen pas bij productie-inrichting.
- B01 verjaardagswidget leest na goedgekeurde geboortedatumwijziging alleen
  maand en dag uit de profielbron, uitsluitend met bestaande opt-in;
  officiële naam of geboortejaar wordt niet aan collega's getoond.
  Dashboardinstellingen en pushbediening blijven op de bestaande plaatsen.
- Geen echte profielfoto-upload in deze fase; initialen zijn zichtbaar.
  Veilige foto-opslag en koppeling aan echte persoonlijke accounts/
  sessiebeheer volgen na aparte acceptatie, zodat fictieve identiteiten
  geen toegang krijgen tot de werkelijke ouderaccountbeveiliging.
- Data in het bestaande afgeschermde B02a-register met dezelfde CAS-versie.
  Geen extra Supabase-tabel, Auth-account of wijziging aan bestaande
  noodcontacten nodig. De afzonderlijke servervlag
  NVO_PORTAL_PROFILE_DETAILS_TEST kan de functionaliteit uitschakelen zonder
  gegevens te verwijderen. De vorige versie houdt opgeslagen JSON-velden
  intact. Uitsluitend testuitrol na alle controles.
