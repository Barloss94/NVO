# B02a – Mijn profiel en noodcontact (proef)
Het eerder goedgekeurde noodcontact is de eerste deelmodule van B02. Alleen
de afgeschermde bestaande testidentiteiten, uitsluitend fictieve gegevens.
De echte personeelsgegevens, officiële gegevenswijzigingen, foto's,
e-mailverificatie en account-/sessiebeheer worden in het volgende B02-deel
uitgewerkt; er worden geen echte contactpersonen of geboortedata toegevoegd.

- Optionele registratie met naam, telefoonnummer en relatie; keuzes voor
  planner en toegewezen coördinator standaard uit. Verwijdering wist het
  contact en de toestemming, maar niet het controlelogboek. Management is
  in deze proef de bestaande hoofdbeheerder, en heeft automatisch recht bij
  registratie. Bevoegde planners krijgen alleen toegang na opt-in.
- Coördinatorstoegang is gekoppeld aan de serverzijdig gecontroleerde
  vrijgegeven, actuele toegewezen dienst (geplande begin/eindtijd,
  Amsterdam-tijd inclusief nachtdienst), uitsluitend eigen toegewezen
  medewerkers, en stopt bij eigen check-out of dienstafsluiting. Geen
  toegang op basis van een zelfgekozen identiteit, een conceptdienst,
  toekomstige/verleden dienst of andere werkruimte. Een dienst die in de
  praktijk uitloopt moet in deze proef ook in de planning worden verlengd;
  geen stilzwijgende verlenging van toegang.
- Alleen een geautoriseerde knop, één bevestiging van noodsituatie, directe
  weergave en belknop. Toestemming wordt opnieuw gecontroleerd bij elke
  raadpleging; geen contactgegevens in doelgroep-, audit- of planningdata.
  Naam/nummer worden pas teruggegeven na geslaagde atomaire registratie
  van auditgebeurtenis. Reactie cache-control no-store; geen lokale opslag,
  automatisch verbergen binnen vijf minuten, bij tabwisseling, identiteit/
  scherm-/dienstwisseling of verlies van toegangsrecht bij opvragen.
  Een eenmaal afgelezen of gekopieerd nummer kan technisch niet worden
  teruggehaald; geen garantie tegen foto's van een scherm.
- Direct vastgelegde interne melding voor betrokken medewerker en management;
  zichtbaar in het portaal met vernieuwen bij schermwisseling en eenmaal
  per minuut wanneer geopend. Geen e-mail/push voor deze nieuwe meldingen
  en geen echte meldingen uit de test. Management ziet raadplegingen en
  verantwoording, geen contactnummer in deze lijsten.
- Definitieve dienstadministratie is afzonderlijk van uitchecken. Per
  raadpleging reden, contact ja/nee, genomen actie, optionele bijzonderheden.
  Afsluiten kan na eigen check-out of einde dienst. Server accepteert alleen
  een volledige, exacte set onafgehandelde eigen raadplegingen en sluit de
  administratie in dezelfde atomaire transactie. Geen latere raadpleging na
  afsluiting. Verantwoording blijft zichtbaar indien de coördinator daarna
  uit de dienstbezetting verdwijnt.
- Afzonderlijk RLS-register met per-werkruimte versie; geen directe
  browserrechten; service-role-only SECURITY INVOKER CAS-functie die voor
  coördinatorhandeling de gelezen planningversie met rijvergrendeling
  controleert. Geen gegevens of accountmutaties buiten de proef. Bestaande
  A01-A08/B01 worden niet gewijzigd; de functie en tabel zijn geïsoleerd.
- Alleen NVO_PORTAL_PROFILE_TEST=true naast alle eerdere poorten: eerst
  code-acceptatie, dan aparte SQL-migratie/rechtencontrole, vervolgens
  gecontroleerde testuitrol. Rollback via oude frontend/Edge of expliciete
  kill-switch; logboek blijft intact. Definitieve bewaartermijnen, echte
  contactgegevens en productieacceptatie worden later vastgesteld.
