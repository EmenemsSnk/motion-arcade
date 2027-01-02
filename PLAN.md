# Motion Arcade: plan

Gry 3D w przeglądarce, sterowane ciałem przez kamerę. Bez instalacji, a obraz z kamery nie opuszcza urządzenia.

**Sprzęt:** telefon i komputer. TV przez laptop i HDMI; później tryb „telefon to kamera, TV to ekran".
**Styl:** kolorowe low-poly, zachód słońca w górach, humor. Interfejs po polsku i angielsku, domyślnie według przeglądarki.

## Wspólne dla obu gier

- **Start:** przycisk włączający kamerę i dźwięk, krótka informacja o prywatności.
- **Kalibracja:** gracz staje prosto, gra dopasowuje się do wzrostu i odległości i podpowiada, jak się ustawić.
- **Menu dłonią:** podniesiona dłoń to kursor, przytrzymanie wybiera. Dotyk i mysz też działają.
- **Podgląd:** mały obraz gracza ze szkieletem w rogu.
- **Pauza:** włącza się sama, gdy gracz wyjdzie z kadru.
- **Klawiatura:** tylko do testów, przechodzi przez tę samą logikę ruchu.

## Gra 1: Yeti Run

**Fabuła:** w schronisku zjadasz ostatni oscypek. Był zarezerwowany przez Yeti, który czekał na niego cały rok. Łapiesz deskę i uciekasz.

| Ruch gracza | W grze |
|---|---|
| Przechył ciała | Skręt |
| Przysiad | Szybsza jazda, przejazd pod gałęzią |
| Podskok | Skok nad kłodą, mocniejsze wybicie ze skoczni |
| Obie ręce w górze w locie | Salto |
| Ręce na boki w locie | Obrót |
| Jedna ręka w górze na śniegu | Rzut 5 oscypkami, Yeti staje i je |

**Zasady:** upadek nie kończy gry, tylko przybliża Yeti. Punkty za dystans, oscypki, triki, przejazd o włos i przewagę na mecie. Na początku trasy gracz uczy się po jednym ruchu i nie może przegrać.

**Pościg:** liczy się prawdziwa odległość, ta z ekranu. Z daleka Yeti rzuca śnieżkami: czerwony znak na śniegu pokazuje, gdzie spadnie kula, i jest ponad sekunda na ucieczkę (na Oślej łączce dłużej). Trafienie przewraca i kosztuje dystans, pudło daje punkty. Dopiero z bliska podbiega i bije łapą z lewej, z prawej albo górą, co zapowiada cień łapy i ryk. Uchyl się od łapy albo przysiądź. Cios z samego bliska kończy zjazd. Oscypek rzucony w tym czasie kończy pościg.

**Widok:** zza pleców, postać kopiuje ręce gracza. Poza pościgiem Yeti widać w lusterku. Gracz ma skradziony oscypek w plecaku. Wstrząsy kamery można wyłączyć.

**Klip:** po przejeździe gra składa film z najlepszych momentów, poziomy albo pionowy. Można go obejrzeć, pobrać, udostępnić i usunąć. Obraz z kamery w rogu tylko za osobną zgodą. Nic nie jest wysyłane.

**Trasy:**
0. **Ośla łączka** (łatwa, gotowa): wolniej, bez przepaści i owiec, przeszkody pojedynczo i daleko od siebie. Około 85 sekund.
1. **Las** (pierwsza wersja): drzewa, kłody, gałęzie, skocznie, owce. Około 90 sekund.
1b. **Realistyczny wygląd** (etap pierwszy gotowy): świerki, głazy, kora i śnieg ze skanów, futro Yeti, dorosła sylwetka. Dalej: gotowe modele postaci z animacjami.
1a. **Swobodna jazda** (gotowa): własna trasa bez Yeti i przeszkód, skocznie, rury i triki.
2. **Wioska:** skoki po dachach, góral na skuterze.
3. **Lodowiec** (gotowy): noc z zorzą, szczeliny w lodzie do przeskoczenia, bryły lodu, najszybszy Yeti. Później: zamieć, lawina.

**Finał** (gotowy): na mecie Yeti daje za wygraną kilka metrów przed graczem, a chciał tylko przynieść żurawinę. Gdy złapie, chce się podzielić. Osobna scenka dla mety i dla złapania, obie można pominąć. Później: odblokowuje się jazda bez końca jako Yeti.

**Wypadanie z trasy:** są cztery odcinki z przepaścią po jednej stronie. Upadek kosztuje przewagę, ale nie kończy gry. Po stronie lasu wpada się w drzewa.

**Obrót i rury:** obrót ciała bokiem lub tyłem (najlepiej z podskokiem) to obrót 180, po nim jedzie się tyłem. Pełny obrót to 360. Przysiad po wybiciu ze skoczni to grab. Na rurę wjeżdża się od przodu albo wskakuje z boku; wjazd w nią z boku to upadek. Po rurze jedzie się samo, przechył z niej zrzuca.

**Yeti w pościgu** nie przenika przez nic: drzewa i bryły lodu na swojej drodze rozbija, widać to też w lusterku.

## Gra 2: Wielki Lot (skoki narciarskie)

**Fabuła:** konkurs skoków, w którym sędziami są Yeti, Babcia Halina i Owca Dolores.

| Ruch gracza | W grze |
|---|---|
| Przysiad | Start i niska pozycja na rozbiegu (szybciej) |
| Podskok lub wyprostowanie na progu | Wybicie, liczy się moment. Za wczesne naprawdę odrywa skoczka od toru: traci prędkość, a przy dużym pośpiechu spada na tor i może spróbować jeszcze raz |
| Podskok lub machnięcie, gdy powietrze niesie (podpowiedź na ekranie) | Noszenie: wyraźnie dłuższy lot |
| Krótki przechył ciała | Równowaga przy podmuchach wiatru. Ręce nie są potrzebne, narty same układają się w V |
| Machanie rękami | Ratuje równowagę i lekko podnosi, z każdym machnięciem słabiej; powyżej 3 machnięć sędziowie odejmują noty |
| Wykrok jedną nogą tuż przed ziemią (albo przysiad z rękami na boki, gdy nie widać stóp) | Telemark, pełne noty |
| Sam przysiad | Prawie telemark, połowa premii |

**Skocznie:** duża (K-110, nocą), mamut do lotów (K-200, w dzień, loty ponad 200 m) i gigant (K-400, o zachodzie, najlepsi lecą ponad 500 m). Każda ma własny rekord. Kamera cały czas zza pleców albo oczami skoczka (wybór przy skoczni).

**Zasady:** najpierw skok próbny z podpowiedziami, bez punktów, potem 2 skoki, suma punktów za odległość i noty, pięciu rywali w tabeli. Lądowanie w dużym przechyle to upadek, po nim skoczek zostaje na śniegu, a narty odpadają. Przed każdym skokiem gracza skacze rywal (można pominąć). Publiczność cieszy się lub zamiera, komentują Mietek i Bożena. Po skoku widać, skąd wzięły się metry. Jak lecieć daleko: niska pozycja do progu, wybicie na samym progu, równo w locie, podskok w noszeniu, ugięte kolana przy lądowaniu.

## Gra 3: Last Chance Keeper

**Fabuła:** finał mistrzostw galaktyki. Bramkarz utknął w toalecie, więc trener wskazuje na osobę sprzedającą kiełbaski: na Ciebie.

**Ruch:** rękawice podążają za dłońmi, wychylenie ciała to robinsonada, podskok sięga górnych piłek.

**Rywale:**
1. **Babcia Halina:** wolna, ale podkręca.
2. **Robot RX-9:** strzela mocno, kierunek zdradza światełko.
3. **Kosmita:** trzy piłki, tylko jedna prawdziwa. Na początku świeci na złoto, potem piłki zamieniają się miejscami.
4. **Trener:** finał, bo obstawił przeciwko własnej drużynie. Patrzy i pokazuje w przeciwną stronę, niż strzeli.

**Zasady:** 5 strzałów na rywala, trzeba obronić 3. Raz na mecz przegraną rundę można powtórzyć (sędzia dostaje kiełbaskę). Rękawica bliska piłce jest do niej lekko przyciągana, żeby wyrównać opóźnienie kamery, a złoty pierścień pokazuje pod koniec lotu, dokąd zmierza piłka. Punkty: złapanie oburącz 150, końcami palców 130, odbicie 100, na klatę 80, do tego premia za serię.

**Widok:** zza bramki, z przezroczystym bramkarzem i obydwoma słupkami w kadrze, po najlepszych obronach powtórka w zwolnionym tempie: bramkarz odbija się, leci, łapie i ląduje (można pominąć). Na klawiaturze strzałki prowadzą rękawice po bramce.

## Etapy

- [x] 1. Rozpoznawanie ruchu, zasady i trasa Yeti Run, testy z botem
- [x] 2. Widok 3D: teren, niebo, kamera, lusterko, śnieg, ślad deski
- [x] 3. Ekrany: start, kalibracja, menu, wynik, pauza
- [x] 4. Publikacja na GitHub Pages: https://emenemssnk.github.io/motion-arcade/
- [ ] 5. **Test gracza na prawdziwej kamerze**, poprawa czułości
- [x] 6. Płynność, przepaście i ładniejsze modele w Yeti Run; druga gra: Wielki Lot
- [x] 7. Grafika według zdjęć gracza (dzień, góry, śnieg, nocna skocznia), obrót 180, grab, rury do ślizgu
- [x] 8. Last Chance Keeper
- [x] 8a. Yeti Run: pościg, żywsze postacie i upadki, finał, klip po przejeździe, język angielski, nowa grafika (**bez testu na prawdziwej kamerze i telefonie**)
- [x] 8b. Poprawki po testach na klawiaturze: lite rury i skocznie, Yeti rozbija drzewa, trasa Lodowiec, nowe loty narciarskie, rzuty bramkarza i nowa bramka
- [x] 8c. Uwagi po drugim teście na klawiaturze: śnieżki i łapa Yeti, siatki i wyciąg, instrukcja i skok próbny, cała bramka w kadrze, galaktyka, postacie ze wszystkich gier z Blendera
- [ ] 9. Wioska i jazda bez końca
- [ ] 10. Dodatki: gra na zmianę dla dwóch osób, telefon jako kamera dla TV

Etap 5 jest przed bramkarzem celowo: obie gry używają tego samego rozpoznawania ruchu.

**Etap 5 jest gotowy, gdy** gracz przejdzie Las bez klawiatury, ruchy są rozpoznawane za pierwszym razem, a gra działa płynnie na telefonie.
