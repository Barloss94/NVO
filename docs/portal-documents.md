# NVO – B04/B05 documenten (proefversie)
Akkoord: centrale registratie en private opslag, contextafhankelijke document- én uploadroutes, bedrijf/afdeling/functie/project/dienst/post/medewerker/groep/individuele rechten, vaste en meerdere posten, flex alle posten, beperkte flex, dynamische planning. Eén document-ID in meerdere routes; onafhankelijke lees/download/upload/bewerk/goedkeur/verwijderrechten in productie. Documenttypen bepalen vertrouwelijkheid, bewaring, goedkeuring, versie en leesbevestiging. Productieroutes halen scope server-side uit actuele planning, organisatie en rechten; de demo laat de hoofdbeheerder uitsluitend fictieve inzetten simuleren. Geen echte documenten op GitHub Pages.

## Demo
De aparte pagina /NVO/medewerkersportaal/ gebruikt de bestaande opaque CMS-testsessie. Websitebeheer krijgt een duidelijke eigen knop. Geen mail en geen extra account. Oefenbestand genereren of eigen fictieve PDF/PNG/JPG/TXT (max 5 MB); server registreert afgeleide koppelingen, SHA-256 en scanstatus. Private quarantaine, aparte bucket en tabel met restrictieve RLS; geen route voor downloaden van uploads of publicatie. Voorbeelddocumenten zijn fictieve verwijzingen. Geen wachtwoord in de portal-database. Geen automatische productieactivering.
 
## Scanner later
De Edge Function nvo-portal-demo gebruikt standaard geen scanner. Alle uploads blijven in quarantaine. De scanadapter gebruikt uitsluitend server-side instellingen:
- NVO_PORTAL_SCAN_MODE=scanner (anders wachtstatus)
- NVO_PORTAL_SCANNER_URL=https://<eigen-scanner-domein>/scan
- NVO_PORTAL_SCANNER_TOKEN: unieke willekeurige waarde (minstens 32 tekens), identiek op VPS en Edge Function.
- NVO_PORTAL_DEMO_DISABLED=true sluit de proefroute.

Op de toekomstige EU-VPS: geïsoleerde niet-geprivilegieerde service voor portal/scanner/server.py, ClamAV en automatisch bijgewerkte virusdefinities; TLS reverse proxy naar 127.0.0.1:8765; netwerkbeperkingen, rate limit, bodylimiet 5 MB, vaste URL, geheimbeheer, geen opslag van logs/bestanden met inhoud. Worker retourneert SHA-256 en clean/blocked; storing, afwijkende hash of verouderde definities = geen vrijgave. Worker heeft geen Supabase-servicekey. Configureer eerst op test; test schone, onscanbare, fout- en geïnfecteerde bestanden in gecontroleerde omgeving. Scannerkoppeling voor nieuwe uploads is voorbereid; nog geen wachtrijworker voor historische uploads, geen bestandvrijgave vanuit demo.

## Productiepoort
De scanner is GEEN productieautorisatie. Categorie A (persoonlijke accounts/MFA, goedgekeurde apparaten, rechten, audit, DPIA, leveranciers, back-up, afzonderlijke omgevingen) blijft bindend. Productie moet echte rooster-/project-/postrecords en autorisatie gebruiken, onafhankelijke goedkeuringsflow voor risicodocumenten, dynamische versies, vrijgave en afgeschermde toegang, wachtrij met retries, bewaarbeleid en verwijdering, logging, hersteltests. Geen omschakeling van demo-uploads naar echte personeelsdata. Scannerinstellingen kunnen later worden aangesloten zonder de frontend opnieuw te ontwerpen; de productiepoort gaat pas open na acceptatie.
