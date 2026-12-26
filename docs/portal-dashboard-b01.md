# B01 – persoonlijk dashboard (ontwikkelproef)
B01 volgt de goedgekeurde persoonlijke dashboardindeling. Alleen de bestaande
afgeschermde NVO-testomgeving en geverifieerde virtuele identiteiten zijn
bedoeld; geen productieactivering of extra accounts.

- Een persoonlijk startscherm, apart van diensten/planning en de
  beheeromgeving. Directe snelkoppelingen openen bestaande bevoegde
  onderdelen. Meldingen, aanwezigheidssignalen en bediening van push blijven
  bereikbaar, onafhankelijk van de gekozen widgets.
- Medewerkers en coördinatoren krijgen eerstvolgende eigen vrijgegeven dienst,
  passende open diensten, beschikbaarheid, eigen inzetfuncties en eigen
  incidentmeldingen; verjaardagen zijn optioneel en standaard verborgen.
  Alleen aangeroosterde eigen diensten worden getoond, ook bij een coördinator.
  Planner en hoofdbeheerder hebben een persoonlijke startpagina met
  snelkoppelingen naar hun afzonderlijke beheeronderdelen.
- Verplaatsen, verbergen, toevoegen, standaard herstellen, favorieten
  selecteren, licht/donker/systeem (standaard systeem). Standaardindeling
  herstellen verandert de afzonderlijke verjaardagskeuze niet.
  De beschikbare routes zijn servergevalideerd; personalisatie geeft nooit
  extra bevoegdheid. Dossier, certificaten, taken, echte profielgegevens en
  andere nog niet gerealiseerde bronmodules zijn geen lege of onbevoegde tegels.
- Persoonlijke voorkeuren synchroniseren via de nieuwe, losstaande
  `nvo_portal_demo_dashboard`-tabel, uitsluitend onder de geverifieerde
  ouderaccount en gekozen identiteit. Geen account- of planningmutatie.
  Optimistische versies voorkomen stil overschrijven door andere apparaten.
  De browserrollen hebben geen directe rechten; RLS staat aan; alleen de
  bestaande Edge-functie benadert de tabel met service-role-rechten.
- Verjaardag is een **fictief** maand/dag-voorbeeld (geen geboortedatum of
  leeftijd). Medewerker/coördinator beslist zelf of oefennaam en maand/dag
  binnen dezelfde oefenwerkruimte zichtbaar zijn; geen publicatie voor
  planner/admin of andere ouderaccounts. Intrekken en uitschakelen van een
  identiteit worden bij de eerstvolgende opvraag verwerkt. Echte verjaardagen
  worden pas uit de geautoriseerde B02-profielbron gekoppeld na besluit over
  de gegevens en toestemming.
- Alleen actief met `NVO_PORTAL_DASHBOARD_TEST=true` naast A01–A06
  en de bestaande productie-/testpoorten. Oude build/Edge-functie blijft
  bruikbaar: instellingen vormen een afzonderlijk register. Bij de
  proefuitrol eerst `portal/db/dashboard-demo.sql` toepassen en de
  beveiligde tabel controleren, daarna de bestaande gecontroleerde
  frontend/Edge-releasevolgorde volgen. Bij herstel blijft de tabel intact,
  uitschakelen van B01 verwijdert geen persoonlijke voorkeuren.
- De echte ontvangst van A06-pushmeldingen op een testtelefoon staat nog
  open en geldt niet als door B01 getest.
