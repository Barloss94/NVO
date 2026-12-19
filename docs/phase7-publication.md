# Fase 7 – Voorbeeldwebsite publiceren

Fase 6 is definitief persoonlijk geaccepteerd op 20 december 2026. De officiële NVO-site, hosting en DNS blijven ongewijzigd. De voorbeeldwebsite is een aparte, statische GitHub Pages-demo, niet bedoeld voor daadwerkelijke sollicitaties, aanvragen of zoekmachine-indexering.

## Publicatiecontrole

- NVO-bronrepository blijft privé. De openbare Pages-demo bevat alleen het gecontroleerde `dist`-pakket: geen broncode, originele JPG/PNG-bestanden, interne ontwerpweergave of geheimen.
- Demo-adres: https://barloss94.github.io/NVO/ (pas beschikbaar na daadwerkelijke succesvolle deployment).
- Alle pagina's hebben de demonstratiemelding, noindex/nofollow en een canonical naar het eigen demo-adres. Noindex is geen toegangsbeperking.
- Geen tracking en geen echte formulierverzending of verwerking. Bij de demo worden bestaande zakelijke contactgegevens weergegeven, zoals in de geaccepteerde preview.
- De 12 projecten, 6 vacatures en 6 nieuwsartikelen zijn demonstratie-inhoud. De eerdere toestemming voor intern beeldmateriaal en fictieve inhoud impliceert niet automatisch toestemming voor openbare verspreiding. Bevestig dat de getoonde beelden en demonstratie-inhoud openbaar gedeeld mogen worden vóór de handmatige publicatiestap. Vervang demo-inhoud vóór officiële productiepublicatie.
- Build, typecheck, npm-audit, security-scan, asset- en routecontrole, kaart/range, mobiele navigatie en fictieve formulierinzending moeten slagen.
- GitHub Pages biedt geen configureerbare volledige beveiligingsheaders zoals de productie-eisen voorschrijven. Behoud de productieblokkades in docs/phase5-security-hosting.md en docs/security-release.md.

## Ingebruikname

1. Open https://github.com/Barloss94/NVO/settings/pages en kies bij Build and deployment -> Source: GitHub Actions. Voor een privérepository moet het GitHub-abonnement Pages ondersteunen. Maak de bronrepository niet openbaar als alternatief zonder aparte toestemming.
2. Controleer de geslaagde workflow Phase 7 - Example publication in https://github.com/Barloss94/NVO/actions. De build en tests draaien automatisch bij een push naar main. Er wordt niet automatisch publiek gepubliceerd.
3. Na expliciete toestemming voor de openbare demonstratie-inhoud en beeldmateriaal: open de workflow, kies Run workflow op main en vink publish aan. De workflow publiceert uitsluitend na succesvolle controles.
4. Controleer het werkelijke publieke adres via HTTPS: alle 7 hoofdonderdelen, detailpagina's, kaart inclusief HTTP-range, video, mobiele navigatie en formulieren, noindex en een echte 404. Registreer de uitkomst en publicatie-URL voordat fase 7 definitief wordt afgesloten.

Status: voorbereid; publicatie, formele inhoudstoestemming en live-controle nog open.
