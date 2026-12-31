# Personeelsintake: geïsoleerde proef

Dit is een ontwikkelkandidaat voor het bestaande NVO-proefportaal, geen productievoorziening.
Alleen een beheeridentiteit kan eigen fictieve conceptdossiers aanmaken. Geen koppeling
met de echte personeelsadministratie, planning, accountaanmaak of documentvrijgave.
Gebruik uitsluitend fictieve gegevens. Een schoon scanresultaat betekent niet dat een
bestand inhoudelijk juist, veilig in iedere context of formeel goedgekeurd is.

## Werking

- Organisatie → Medewerkers aanmaken → Nieuwe medewerker.
- Kies een fictieve naam, functie en meerdere PDF/PNG/JPG/TXT-bestanden.
- Per bestand maximaal 25 MiB (26.214.400 bytes). De limiet geldt niet voor de gezamenlijke selectie.
- Kies documenten direct in de juiste categorie: VKR-pas, VCA-certificaat, arbeidsovereenkomst, rijbewijs, opleidingsbewijs, BRL-kwalificatiebewijs, algemeen certificaat of overig. Voor VKR-pas en rijbewijs zijn voorzijde, achterzijde en beide zijden in één bestand afzonderlijke uploadvelden en opgeslagen categorieën. Oude documenten zonder zijde blijven intact. Dit is nog geen verplichte documentenlijst per functie.
- Eén actie maakt het conceptdossier aan en verstuurt de geselecteerde bestanden afzonderlijk.
- Opgeslagen bestanden blijven in de bestaande private quarantaine; de database bewaart
  de wachtrij onafhankelijk van de geopende browser. Onverzonden bestanden moeten na
  het sluiten van de pagina opnieuw geselecteerd worden.
- De werktaak verwerkt één bestand tegelijk en streamt het quarantaineobject direct naar de HTTPS-scanner (geen tweede volledige buffer in de Edge-functie). De oorspronkelijke grootte en SHA-256 worden gecontroleerd; de VPS moet de volledige inhoud ontvangen en de verwachte hash teruggeven. Bij storing maximaal vijf pogingen, pauzes 30 sec, 2, 5 en 15 minuten.
- Een definitieve scanfout kan handmatig opnieuw worden ingepland. Geblokkeerde
  bestanden kunnen nooit worden goedgekeurd of vrijgegeven.
- Alleen een schoon document kan een aparte fictieve beoordeling krijgen. Er is
  bewust geen download-, vrijgave-, verwijder- of productieaccountfunctie.
- Voorlopige proefgrenzen: 10 dossiers per beheerder, 20 bestanden per dossier
  (inclusief vervangen of mislukte documenten). Geen echte medewerkersgegevens.

## Gecontroleerde ingebruikname (nog niet uitgevoerd voor deze kandidaat)

1. Controleer in een geïsoleerde demo-database de bestaande quarantainebucket:
   private, 26.214.400 bytes, application/octet-stream, geen directe leesrechten.
   Verifieer de bestaande demo-identiteiten en werkende HTTPS-scanner.
2. Pas `portal/db/demo-onboarding.sql` en daarna `portal/db/demo-onboarding-categories.sql` alleen toe na inspectie en back-up.
   Test RLS, RPC-rechten, gelijktijdige claims en leaseverval.
3. Pas `portal/db/demo-onboarding-worker-auth.sql` toe. De databasevlag staat
   standaard uit. De scheduler geeft alleen voor werkelijk wachtend werk een
   willekeurig ticket voor maximaal 60 seconden uit. Alleen de hash wordt bewaard;
   de Edge-taak verbruikt het ticket eenmaal via een service-role-RPC.
   Er is geen vaste geheime waarde in de HTTP-wachtrij of frontend, en geen
   afzonderlijke Edge-secret nodig. Onbevoegde rollen kunnen geen tickets uitgeven
   of gebruiken. De aparte externe scanner gebruikt ongewijzigd zijn bestaande token.
4. Bouw en deploy de Edge-kandidaat met bestaande demo-instellingen terwijl
   de databasevlag uit staat. Gebruik het bestaande code-only package-script.
   Configureer de cron-taak uit `portal/db/demo-onboarding-cron.sql` met de
   exacte project-URL. Verifieer toegangsrechten, pg_cron, pg_net, uitgifte,
   verval en eenmalig gebruik. De databasevlag uit of een expliciete
   `NVO_PORTAL_ONBOARDING_TEST=false` sluit de functie.
5. Activeer de databasevlag uitsluitend in het proefportaal; publiceer de bijpassende
   frontend. Na controle kan de vlag weer uitgeschakeld worden.
6. Test de onderstaande scenario's daadwerkelijk met fictieve bestanden.

## Acceptatie vóór verdere uitrol

- Beheerder kan meerdere verschillende documenten selecteren en in één actie indienen;
  onbevoegde rollen en een tweede beheerder krijgen geen toegang tot diens dossiers.
- Een correct bestand van precies 25 MiB wordt verwerkt, 25 MiB + 1 byte geweigerd.
- Schoon bestand, EICAR en versleutelde PDF: respectievelijk schoon,
  geblokkeerd en geblokkeerd. Geen download of vrijgave na iedere uitkomst.
- Verschillende bestanden in één selectie blijven onafhankelijk van elkaar.
- Sluit de browser na opslag en controleer later de persistente wachtrij.
- Dubbele aanvragen en verloren uploadbevestiging veroorzaken geen duplicaten;
  een gewijzigd bestand mag niet hergebruiken wat al in quarantaine ligt.
- Zet uitsluitend de proefscanner tijdelijk stil: status blijft in quarantaine,
  automatische retries volgen, na herstel wordt opnieuw gescand.
- Gelijktijdige worker-aanvragen gebruiken maximaal één geldige lease; oude
  lees- of schrijfresultaten kunnen geen nieuwere scan overschrijven.
- Controleer de HTTP-respons, statusovergangen en geheime instellingen zonder
  documentinhoud, tokens of persoonsgegevens in logs te plaatsen.
- Controleer de nieuwe interface op desktop en mobiel, inclusief verlopen sessies.

## Terugval en productiegrenzen

Schakel eerst de databasevlag en de cron-taak uit (eventueel ook `NVO_PORTAL_ONBOARDING_TEST=false`); bewaar
quarantaine en statusrecords voor onderzoek. Verwijder geen bestaande gegevens
automatisch. Voeg vóór gebruik met echte gegevens onder meer bewaartermijnen,
verwijdering/opruiming van quarantaine, echte documentrechten, een gecontroleerde
vrijgavestroom, verplichte documenten per functie, auditregistratie, monitoring,
beschikbaarheidsafspraken en de bedrijfsprocedures toe. Geen formele normaftekening.

