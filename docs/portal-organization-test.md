# Geïntegreerde uitbreiding medewerkersportaal – testkandidaat

B03–B07, B09/B10/B12/B13 en C03/C06–C09: één aanvullende omgeving binnen het
bestaande portaal; C10 (MARA) uitgesteld. Gebruik bestaande testidentiteiten, profiel,
medewerker-ID, planning, CAS en RLS. Geen extra auth-accounts of tabellen. 
De bestaande testupload/quarantaine voorkomt dat echte binaire documenten worden
vrijgegeven zonder operationele scanner; documenttekst kan wel proefmatig worden
opgeslagen en als versie worden gepubliceerd. Proefondertekening is geen juridische
handtekening. Geen betaling, medische diagnose, externe e-mail of productiepublicatie.

## Bevoegdheid
Directie beheert personeelsrecords en conceptversies; planner ziet uitsluitend
operationele certificaatmetadata en algemene/project/dienst/post-documenten.
Medewerker/coördinator ziet eigen persoonsdocumenten, gepubliceerde werkinstructies
van eigen zichtbare dienst/post en eigen overige records. Bevestiging is per exacte
gepubliceerde versie. Nieuwe conceptversies worden niet gelekt. 
Medewerkers kunnen eigen declaratie en minimale afwezigheid melden; directie
beoordeelt/sluit af. Een afwezigheidsmelding wijzigt planning niet automatisch.
Certificaten zijn niet automatisch een inzetkwalificatie. Een opleiding creëert 
niet automatisch een certificaat. Materiaal volgt ontvangst en retour.
Gedeelde profielversie voorkomt verloren mutaties. Bij planningsgebonden
publicatie en bevestiging is de planningsversie onderdeel van de CAS.

## Afronding / vervolg
- Testen van alle autorisaties, statusovergangen en rolwissels; browser 390px/1440px.
- Controleer documenthistorie, project/post-scope, meldingen, export,
  dossierzoekfuncties, documenten downloaden, terugdraaibaarheid, en
  aansluiting van certificaten, taken en opleidingsdata op dashboard.
- Uitbouw van bestaande notificaties zonder privégegevens in push.
- Productievoorbereidingen (scanner, echte auth, e-mail, bewaartermijnen,
  juridisch/AVG, onderhoud/backup) zijn niet hetzelfde als de testrelease.
- Feature rollback: NVO_PORTAL_ORGANIZATION_TEST=false, behoud van proefrecords.

## Aanvulling tweede kandidaat
Documenten zijn lokaal filterbaar op medewerker, categorie en zoekterm, en
geautoriseerde tekstversies zijn als TXT te downloaden. Directie kan de volledige
versiehistorie raadplegen. Het bestaande persoonlijke dashboard toont alleen eigen
of rolgebonden open acties en opent de juiste module. De 30-dagen-waarschuwing is
informatief (geen automatische blokkade); de planner ziet alleen de
operationele certificaatmetadata. Scopecontrole is getest tegen daadwerkelijke
dienst-/posttoewijzing inclusief intrekking van toegang na verwijderen uit dienst.
De bestaande mailing/push-inbox is nog niet uitgebreid met deze nieuwe
personeelsacties.
Bij dienst-, project- of postspecifieke publicatie en bevestiging is een
opgeslagen proefplanning vereist. De centrale testfixture gebruikt in alle
modules dezelfde coördinator. Het aanvullende register is begrensd tot 450 kB
om ruimte te behouden voor profiel- en noodcontacthistorie.

## Organisatieacties in het bestaande meldingencentrum
Het bestaande meldingencentrum toont een actuele, rolgebonden telling van
open personeelsacties, naast de bestaande ongelezen berichten. Direct na een
handeling en met de bestaande 60-secondenpoll wordt de telling bijgewerkt.
Acties verwijzen naar het onderdeel waar ze worden afgehandeld; ze worden niet
als gelezen gemarkeerd. Er gaat geen vertrouwelijke inhoud naar push of e-mail.
De huidige mobiele/desktoptests controleren documentpublicatie, leesbevestiging,
taakafhandeling en declaratiebeoordeling.

## Kleding en materiaal: catalogus en uitgiftes
Directie maakt een algemeen kleding- of materiaalartikel aan, met naam, type en
optionele omschrijving. Een artikel kan aan meerdere medewerkers worden
uitgegeven; elke uitgifte houdt afzonderlijk het aantal, de maat, het kenmerk
(bijvoorbeeld serienummer), een opmerking en de datum bij. Vanuit de catalogus
is zichtbaar aan wie het is uitgegeven; vanuit de medewerkerslijst welke
artikelen iemand heeft. Dit is een uitgifteregister, geen voorraadadministratie.
Retourregistratie sluit de gehele betreffende uitgifte af; een deelretour is
nog geen aparte handeling. Directie kan een fysieke retour ook direct registreren.
Medewerkers zien alleen eigen uitgiftes en kunnen ontvangst bevestigen en retour
aanvragen. Coördinatoren krijgen geen extra rechten. De planner krijgt geen
toegang tot het register. Catalogusartikelen kunnen worden bewerkt,
gearchiveerd of opnieuw geactiveerd; bestaande uitgiftes blijven bewaard.
Eerdere persoonsgebonden materiaalregels blijven zichtbaar en kunnen bij een
actieve uitgifte via bewerken expliciet aan een catalogusartikel worden gekoppeld.
Een gedeelde profiel-CAS bewaakt ook deze wijzigingen. Er is geen
databasemigratie nodig; alle data blijft binnen de geïsoleerde testregistratie.
