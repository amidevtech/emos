> Aktualizacja implementacji: plan tygodnia pokazuje wybrane i dostępne zadania według Areas, w kolejności Matrycy. Big Rocks, cele okresowe, statystyki i wymuszone decyzje Q1 zostały wycofane. Today służy do pracy z datami, a Review do przeglądu wykonanych i niewykonanych zadań. Poniższy dokument zachowuje wcześniejszy projekt jako kontekst historyczny. Aktualny opis obsługi znajduje się w README.md.

# EMOS — Engineering Manager OS

## Plan implementacji · odpowiedzialności, priorytety i realizacja

**Cel** — w poniedziałek widzę zarówno pilne sprawy, jak i odpowiedzialności, które najłatwiej mi pominąć. Codziennie wybieram pracę na dziś. W piątek sprawdzam, gdzie nastąpił postęp i co świadomie odkładam.

**Decyzja o Areas** — lista jest konfigurowalna, bez limitu ośmiu pozycji. Osiem to obecny zestaw odpowiedzialności w skarbcu Dev. Planowanie ma działać także przy zerze, jednej, dziewięciu i kilkudziesięciu rolach. Obciążenie oceniamy na podstawie wybranych zobowiązań i dostępności w Outlooku.

Dokument zastępuje wcześniejszy plan rozwoju. Bazą jest EMOS z obsługą klawiatury z commitu `f519c39`. Poniższe funkcje są zaplanowane. Przykładowe cele, częstotliwości i progi służą do wypróbowania.

[Areas](#1-areas) · [Matrix](#2-matrix) · [Week](#3-week) · [Today](#4-today) · [Review](#5-review) · [Notes i Kanban](#6-notes-i-kanban) · [Klawiatura](#7-klawiatura) · [Dane](#8-dane) · [Wdrożenie](#9-wdrożenie) · [Odbiór](#10-odbiór)

### Jeden przebieg pracy

| Moment | Widok | Decyzja |
| --- | --- | --- |
| Podczas spotkania | Inbox / Quick capture | Zapisuję myśl w zwykłej notatce. |
| Po spotkaniu | Structured Inbox | Zachowuję informację w tygodniu lub w projekcie, tworzę zadanie albo projekt. |
| Przy zmianie sytuacji | Matrix | Ustalam ważność, pilność i kolejność projektów w całym portfelu. |
| Początek tygodnia | Planning → Week | Sprawdzam Q1, przeglądam role, wybieram najważniejsze rezultaty i oceniam dostępność. |
| Rano | Planning → Today | Wybieram zadania, sprawdzam rezerwacje i kontakty. |
| W ciągu dnia | Kanban | Wykonuję, deleguję, czekam na odpowiedź lub rezerwuję czas w Outlooku. |
| Koniec tygodnia | Planning → Review | Porównuję plan z wykonaniem, decyduję o zaległościach i sprawdzam postęp w rolach. |

```text
Inbox   Structured Inbox   Matrix   Planning   Kanban   Closed
                                    Week · Today · Review
```

Planning jest jedyną dodatkową zakładką. Ustawienia zawierają definicje Areas. Szczegóły projektu i zadania mieszczą się w istniejącym panelu oraz formularzach. Każde zadanie ma jeden checkbox źródłowy w projekcie.

## 1. Areas

### Pierwsza konfiguracja

W Settings → EMOS → Areas użytkownik może zacząć z pustą listą albo wczytać proponowany zestaw do edycji. Zastosowanie zestawu wymaga podglądu. Kolejne uruchomienia zachowują własne nazwy, kolejność i archiwum. Nazwy ról z Dev występują wyłącznie w opcjonalnym szablonie.

| Grupa | Area | Skrót | Przykładowy cel Big Rocks | Okres |
| --- | --- | --- | ---: | --- |
| Delivery | FCM | FCM | 2 | tydzień |
| Delivery | OMTC Migracja do FCM | OMTC | 1 | tydzień |
| Delivery | PT-Link | PTL | 1 | 2 tygodnie |
| Delivery | CRA | CRA | 1 | tydzień |
| Leadership | Security Leader | SEC | 1 | tydzień |
| Leadership | RTE | RTE | 1 | 2 tygodnie |
| Leadership | People Leadership | PPL | 2 | tydzień |
| Growth | Personal Development | DEV | 1 | 2 tygodnie |

CRA to samodzielny duży projekt z własnym obszarem odpowiedzialności, celem i historią. People Leadership obejmuje prowadzenie zespołu i rozwój ludzi. Personal Development dotyczy rozwoju własnego. Grupy jedynie porządkują listę. Mogą mieć własne nazwy, można je też pominąć.

### Zarządzanie rolami

- **Dodawanie** — wymagane jest tylko pole nazwy. Skrót, grupa, cel, okres i próg ostrzeżenia o braku postępu są opcjonalne. Nowa rola domyślnie działa bez minimum. Odrzucić pustą nazwę i powtórzoną nazwę lub skrót po pominięciu wielkości liter i skrajnych spacji.
- **Edycja** — stały identyfikator Area powstaje raz. Zmiana nazwy lub grupy aktualizuje bieżące widoki jednym zapisem. Użytkownik może zmieniać kolejność przyciskami i klawiaturą.
- **Cel** — liczba kluczowych zobowiązań na tydzień, dwa tygodnie lub miesiąc kalendarzowy. Zero oznacza brak minimum. Dla dwóch tygodni zapisać datę poniedziałku rozpoczynającego pierwszy cykl. Przy zmianie celu domyślnie zaproponować następny okres.
- **Pauza** — do wskazanej daty zawiesza oczekiwanie postępu. Po jej upływie obszar wraca do przeglądu. Projekty nadal są dostępne w Matrix i Kanbanie.
- **Archiwizacja** — np. po zakończeniu migracji OMTC. Pokazać liczbę aktywnych projektów i zaplanowanych działań. Można je przepisać po podglądzie lub zachować historyczne przypisanie. Nadal pokazujemy otwarte zobowiązania, kontakty i Q1. Archiwalna rola znika z domyślnego wyboru przy nowych projektach. Przywrócenie używa tego samego ID.
- **Usunięcie** — dostępne tylko dla nieużywanego obszaru bez powiązań i historii. W pozostałych przypadkach proponować archiwizację.
- **Większa liczba ról** — wyszukiwanie, zwijane grupy i filtr „Do decyzji”. Zawsze dostępny pełny wykaz. Widok tygodnia pokazuje także aktywne role bez projektów.

### Przypisanie do pracy

Każdy projekt ma najwyżej jedno główne Area. Zadania dziedziczą je automatycznie. Opcjonalny wyjątek w szczegółach zadania pozwala wskazać inną rolę i przywrócić dziedziczenie. Obowiązuje kolejność: wyjątek zadania → Area projektu → Bez przypisania.

Przykład — projekt „Pen Testy FCM” należy do FCM. Zadanie „Ustalić standard reagowania na podatności dla wszystkich zespołów” przypisuję do Security Leader. Wynik liczy się raz, dla SEC. Projekt zachowuje jeden wiersz i pozycję w Matrix.

Przy tworzeniu projektu pole Area jest opcjonalne. Starsze projekty trafiają do „Bez przypisania”. Dodać filtr i możliwość przypisania wybranych projektów po podglądzie. Nie zmieniać plików przy samym uruchomieniu. Przy zerze Areas Week i Today działają na jednej liście zadań, a panel równowagi jest ukryty.

## 2. Matrix

Jedna globalna macierz ustala porządek Q1 → Q2 → Q3 → Q4, wewnątrz ćwiartki według `emos_rank`, z ID projektu jako rozstrzygnięciem remisu. Planowanie wykorzystuje ten porządek przy przedstawianiu propozycji.

| Wymiar | Przykład | Co zmienia użytkownik |
| --- | --- | --- |
| Odpowiedzialność | SEC | Przypisanie projektu lub konkretnego zadania |
| Priorytet | Q2, pozycja 8 | Miejsce projektu w Matrix |
| Zobowiązanie | W51, Big Rock, środa | Wybór tygodnia i dnia |
| Realizacja | Delegated | Kolumnę zadania |
| Czas pracy | Środa, 10.00–11.30 | Rezerwację w Outlooku |

- Na kartach i w Topics mała neutralna etykieta Area. Kolor nadal oznacza ćwiartkę. Skrót ma pełną nazwę dostępną dla czytnika ekranu.
- Filtr Matrix dotyczy roli projektu. W Week i na kartach zadań Kanbanu filtr dotyczy efektywnej roli zadania. Przy wyjątku pokazać jego skrót obok tytułu zadania.
- Wyszukiwanie i filtr Area blokują przeciąganie oraz skróty zmiany kolejności w Matrix. Jedną akcją można wyczyścić filtry i wrócić do tej samej karty.
- Zmiana rankingu odświeża kolejność sugestii. Wybranie zadania do planu zachowuje ranking, ćwiartkę i status. Q4 jest dostępne w pełnym backlogu.
- Projekt z piętnastoma zadaniami Q1 trafia do przeglądu jako jeden projekt. Samo oznaczenie Q1 nie zapisuje piętnastu pozycji w planie.

## 3. Week

### Poniedziałek w czterech krokach

1. **Przejrzyj Matrix.** Pokaż skrót do macierzy, zmiany od poprzedniego przeglądu oraz zaległe zobowiązania. Po powrocie zachowaj wybrany tydzień, filtr i fokus.
2. **Rozstrzygnij Q1.** Dla każdego pilnego projektu wskaż konkretne zadanie, przejdź do delegowania, potwierdź rezerwację w Outlooku, zmień ćwiartkę lub odłóż decyzję z opcjonalną przyczyną. Przy projekcie bez zadania zaoferuj dodanie pierwszego kroku. Nowe Q1 pojawiają się także w trakcie tygodnia.
3. **Przejrzyj Areas.** Pokaż zaplanowane Big Rocks, pozostały cel i ostatni osiągnięty wynik. Po wybraniu roli pokaż zadania ułożone według Matrix, a wewnątrz projektu według pliku. Zobowiązania wybrane w poprzednim kroku są już widoczne. Rozdziel działania możliwe do wykonania od oczekiwania na innych.
4. **Sprawdź wykonalność.** Pokaż liczbę zwykłych zadań, Big Rocks, kontaktów i rezerwacji oraz rozkład Q1–Q4. Użytkownik porównuje to ze swoim Outlookiem. Może zmniejszyć plan, świadomie pominąć rolę albo zostawić ją do decyzji. Zmiany zapisują się na bieżąco.

### Szkic widoku

```text
Planning    [Week]  Today  Review               ‹  2026-W51  ›
Q1 do decyzji 1       Big Rocks 3       Obszary do decyzji 3

Odpowiedzialności                  Security Leader · cel 1
Delivery                           Ostatni postęp 18 dni temu
  FCM                 2/2          Propozycje według Matrix
  OMTC                0/1          Q2 · 8   Security Strategy
  PT-Link      cel osiągnięty        ☆ Uzgodnić standard obsługi luk
  CRA                 1/1          Q2 · 12  Security Review
Leadership                           ☆ Przygotować zakres przeglądu
› Security Leader     0/1
  RTE              pominięto       [Dodaj zadanie]  [Pomiń ten tydzień]
  People Leadership   0/2
Growth                             W   Zaplanuj     B   Big Rock
  Personal Development   pauza     T   Dziś        P   Szczegóły
```

Na wąskim panelu wybór roli otwiera listę zamiast drugiej kolumny. Esc wraca do listy odpowiedzialności. Wariant „Wszystkie” pokazuje plan w kolejności globalnej, niezależnie od grup.

### Reguły zobowiązań

- **This Week** — zadanie wybrane na wskazany tydzień, opcjonalnie bez konkretnego dnia. **Big Rock** to istniejące zadanie świadomie wybrane jako ważny rezultat. Przykład dla Security — „Uzgodnić właścicieli i terminy napraw krytycznych luk”. Sama liczba drobnych czynności nie wypełnia celu Big Rocks.
- **Stan decyzji** ma wartości „Do decyzji”, „Zaplanowano” i „Świadomie pomijam”. Pokazywać osobno stopień pokrycia celu. Jeden wybór przy celu dwóch daje „Zaplanowano 1/2”. Pomiń dotyczy wyłącznie wybranego tygodnia. Jeżeli są już wybrane zobowiązania, pokazać je do rozstrzygnięcia zamiast je usuwać.
- **Okresy dłuższe niż tydzień** — pokazywać liczbę wykonanych w okresie, wybranych otwartych i pozostałe minimum. Dla celu dwutygodniowego 1 wykonany w pierwszym tygodniu pokrywa cały okres. Pominięcie jednego tygodnia nie zeruje celu całego okresu. Okres miesięczny rozliczać po dacie wykonania. Przy tygodniu na przełomie miesięcy pokazać oba okresy i poprosić o dzień przed zaliczeniem planu do konkretnego miesiąca.
- **Jedno otwarte zobowiązanie** na zadanie. Przeniesienie do kolejnego tygodnia zapisuje poprzednią decyzję jako przeniesioną i pyta, czy utrzymać gwiazdkę. Przy przeniesieniu z przyszłości na dziś pokazać daty przed zmianą.
- **Próba równowagi** — pięć zadań FCM może pozostawać najwyżej w Matrix. Podczas planowania trzeba jednak zobaczyć również puste SEC. Wybór SEC z Q2 nie zmienia kolejności FCM. Użytkownik może świadomie poświęcić tydzień wyłącznie FCM.

## 4. Today

**Rano** — najpierw pokaż niewykonane pozycje z poprzednich dni, pilne Q1 do rozstrzygnięcia, rezerwacje i należne kontakty. Z tygodnia zaproponuj niewykonane Big Rocks, zwłaszcza w długo pomijanych obszarach. Przy sugestii podaj konkretny powód, np. „SEC · 0/1 · ostatni postęp 18 dni temu”. W obrębie grupy stosuj kolejność Matrix. Użytkownik wybiera pozycje na dziś.

**W ciągu dnia** — lista zawiera wybrane działania, kontakty i rezerwacje. W jednym wierszu pokazujemy wszystkie powody obecności zadania. Dla oczekującej delegacji podstawową akcją jest „Zapisz kontakt”, dla zadania własnego „Wykonaj”. Zakończenie zadania wywołuje tę samą operację co w Kanbanie.

**Pod koniec dnia** — przy niewykonanej pozycji wybór „Dziś”, „Inny dzień”, „Zostaw w tygodniu” lub „Zwróć do backlogu”. Po północy zaległe pozycje czekają na decyzję. System nie przesuwa dat samodzielnie. Można przeznaczyć cały dzień na FCM, a następny na Security. Równowagę oceniamy w skali obowiązującego okresu.

```text
Planning    Week  [Today]  Review              Czwartek, 17 grudnia
Wczoraj · 2 do decyzji                          [Przejrzyj]

Dzisiaj
  Q1  FCM  ☐ Zatwierdzić wydanie
  Q2  SEC  ★ Uzgodnić plan napraw            10.00–11.30 · Outlook
  Q2  PPL  ★ Przygotować plan rozwoju

Wymaga kontaktu
  Q2  PTL    Ola · potwierdzenie kosztów        [Kontakt] [Przełóż]

Pozostało w tygodniu · 6                        [Wybierz zadania]
```

Dzień przeliczamy po zmianie daty lokalnej, wybudzeniu i aktywacji okna. Przypomnienia działają w otwartym EMOS. Poprzedni tydzień w Review zachowuje faktyczne daty decyzji.

## 5. Review

### Dwa pytania na piątek

1. **Czy plan obejmował moje odpowiedzialności?** Dla każdej roli pokaż liczbę wybranych Big Rocks, obowiązujący cel i świadome pominięcia. Zapisz pierwszy zatwierdzony plan jako punkt odniesienia. Późniejsze dodatki, rezygnacje i przeniesienia pokazuj osobno. Bez zatwierdzenia wyświetl „Plan roboczy”.
2. **Co faktycznie posunęło się naprzód?** Pokaż wykonane Big Rocks i wszystkie ukończone zadania, także spoza planu. Osobno pokaż rozkład ukończonych zadań według Q1–Q4 z chwili wykonania. Są to liczby zadań. Informację o udziale czasu można uzyskać dopiero z danych o czasie pracy.

Przykład tygodnia z fikcyjnymi wynikami:

| Area | Cel | Wybrano ★ | Wykonano ★ | Wszystkie wykonane | Wniosek |
| --- | ---: | ---: | ---: | ---: | --- |
| FCM | 2 | 2 | 2 | 15 | Cel osiągnięty |
| CRA | 1 | 1 | 1 | 3 | Cel osiągnięty |
| Security Leader | 1 | 1 | 0 | 4 | Cztery drobne sprawy, kluczowy rezultat nadal otwarty |
| People Leadership | 2 | 1 | 1 | 2 | Częściowy postęp |
| RTE | 1 | 0 | 0 | 0 | Świadome pominięcie w tym tygodniu |

### Historia i reguły liczenia

- Widok ostatnich ośmiu tygodni z wierszem na Area. Liczba wyświetlanych tygodni jest niezależna od liczby ról. Stany tekstowe i ikony — cel osiągnięty, częściowy postęp, brak postępu, pominięto, pauza, bez celu, brak danych. Przy dłuższym cyklu wynik tygodnia pokazuje wkład, a ocena celu następuje na koniec cyklu.
- Zapisać przy wykonaniu ID zadania, projektu, Area, nazwę roli, ćwiartkę, datę, tydzień planu i oznaczenie Big Rock. Wliczać zadanie tylko raz w okresie, także po kilku przełączeniach checkboxa. Zaznaczenie gwiazdki po wykonaniu nie podnosi wstecz wyniku.
- Odznaczenie przed zamknięciem okresu cofa bieżące zaliczenie. Ponowne otwarcie po zamknięciu przeglądu pozostawia wcześniejszy raport i zapisuje nowe zdarzenie. Zmiany Area, rankingu i nazwy projektu nie przepisują historii. W przypadku późniejszego wykonania przeniesionego zadania wynik trafia do okresu wykonania.
- Podczas Review rozstrzygnąć niewykonane zobowiązania, sprawy Delegated i Pending oraz projekty bez następnego działania. Zaproponować zamknięcie projektów, których wszystkie zadania są gotowe. Zakończenie przeglądu zapisuje podsumowanie w danych planu. Opcjonalny eksport wybranych wyników do notatki tygodniowej wymaga podglądu i sprawdzenia powtórzeń.

### Sugestie wymagające uwagi

| Sytuacja | Co można zrobić |
| --- | --- |
| Q1 bez decyzji | Przejdź do projektu, wybierz następny krok lub popraw priorytet |
| Area ma cel, ale brakuje planu | Pokaż dostępne zadania lub świadomie pomiń tydzień |
| Od ostatniego Big Rock minął próg ustawiony dla roli | Pokaż ostatni wynik i propozycje kolejnych kroków |
| Większość zobowiązań przypada na jedną rolę | Pokaż proporcję, np. 7 z 10, i pozostałe role |
| Brak zaplanowanego Q2 | Sprawdź najważniejsze niepilne sprawy w każdej roli |
| Ten sam Big Rock przeniesiono kolejny raz | Podziel zadanie, przeplanuj albo zrezygnuj |
| Area bez otwartego zadania | Utwórz pierwszy projekt lub zadanie, ewentualnie wstrzymaj obszar |

Sugestie są dostępne w widoku Planning, z odnośnikiem do powodu. Pokazujemy je bez wyskakujących okien i automatycznych zmian rankingu. Rozróżniamy świadome pominięcie od braku decyzji. Pauza zawiesza naliczanie zaniedbania, a pominięcie pozostaje widoczne w historii. Przy braku wcześniejszych danych liczymy od rozpoczęcia obserwacji i podpisujemy tę datę.

## 6. Notes i Kanban

### Informacja do projektu

W Structured Inbox rozszerzyć „Add to project” o wybór **Task / Note** i wyszukiwanie projektu. Panel projektu otrzymuje akcję dopisania informacji bezpośrednio do Notes. Dla wpisu z Inboxa stosować lokalny dzień zapisu, dla nowej notatki w panelu — dzień bieżący. Rozwijać istniejącą sekcję `## Notes` lub `## Notatka`, zachowując tekst wprowadzający i ręczne podpunkty.

```markdown
## Notes

Cel migracji i uzgodniony zakres.

### 2026-12-17

- Zespół potwierdził dostępność środowiska.
- Decyzja o rozpoczęciu prób w styczniu.

### 2026-12-18

- [[Ola]] prześle szacunek kosztów.
```

Ponowny wpis pod tym samym dniem dopisuje punkt. Zachować listy zagnieżdżone, linki, ręczne sekcje i kolejność dni. Dopisanie Note nie tworzy zadania. Checkbox w Notes pozostaje poza licznikiem Tasks. Przy niejednoznacznym układzie pokazać miejsce zapisu do weryfikacji. W tygodniu i Notes używać czystego Markdowna bez godzin oraz technicznych znaczników wpisów.

### Statusy i Outlook

Ustawienia przypisują zachowanie do trwałego ID konfigurowalnej kolumny. Przy istniejących własnych nazwach pokazać propozycję do potwierdzenia. Nowa kolumna domyślnie działa zwyczajnie. Zmiana nazwy lub kolejności zachowuje reguły.

| Kolumna | Opcjonalne informacje | Zachowanie |
| --- | --- | --- |
| Delegated | Osoba, dzień przekazania, Follow up | Kontakt w Today po nadejściu dnia |
| Pending | Powód blokady, od kiedy czekam, Follow up | Kontakt, przełożenie albo odblokowanie |
| Calendar | Data, opcjonalne godziny i link do wydarzenia | Potwierdzenie zarezerwowanego czasu w Outlooku |
| Doing | Bieżące wykonanie | Dostępne niezależnie od wyboru Today |
| Done | Chwila wykonania | Zapis wyniku, wyciszenie kontaktu, obecna propozycja zamknięcia |

- Outlook pozostaje kalendarzem. Użytkownik tworzy spotkanie z samym sobą, potem odnotowuje rezerwację w Calendar. Zadanie bez daty pozostaje widoczne jako „Data nieuzupełniona”. Po minięciu rezerwacji otwarte zadanie wymaga decyzji. Zmiana daty w EMOS aktualizuje tylko lokalną informację. Pełna synchronizacja i drugi kalendarz są poza zakresem.
- Zapisanie kontaktu można zakończyć podaniem kolejnej daty albo wyczyszczeniem przypomnienia. Otrzymana odpowiedź nie musi kończyć zadania. Wznowienie z Done wymaga świadomego przywrócenia starego kontaktu.
- W Kanbanie dodać filtry **All / This Week / Today / Waiting**, wybór Area i osoby. Waiting obejmuje aktywne role kolumn Delegated i Pending. Osoba może być tekstem lub linkiem do notatki. Wzmianka w Notes nie przypisuje odpowiedzialności. To wystarcza do pierwszej wersji przygotowania do 1:1.
- Filtr pokazuje pasujące karty i ukrywa pozbawione ich wiersze. Zmienione zadanie może zniknąć z filtra — fokus przechodzi do następnego wyniku, a przy pustej liście do kontrolek filtra. Widok All przywraca pełny układ.
- **Compact** jako opcja. Mniejsze odstępy, zwijane wiersze na desktopie, licznik ukończonych pozycji, akcje pomocnicze przy najechaniu i fokusie. Przy jednym zadaniu o nazwie projektu oszczędzić miejsce, zachowując dostępny tytuł, checkbox i status. Nie ukrywać celu przeciągania ani kolumny osiągalnej klawiaturą.

## 7. Klawiatura

| Kontekst | Klawisz | Efekt |
| --- | --- | --- |
| Zadanie w Kanbanie lub Planning | W | Dodaj do wybranego tygodnia lub usuń z planu. W Kanbanie użyj bieżącego tygodnia |
| Zadanie | B | Włącz Big Rock i automatycznie dodaj do tygodnia. Ponowne B usuwa tylko gwiazdkę |
| Zadanie | T | Dodaj na dziś i do bieżącego tygodnia. Ponowne T usuwa dzień i zachowuje tydzień |
| Zadanie | P | Otwórz szczegóły planowania, w tym wybór innego dnia |
| Zadanie | F | Ustaw lub zmień datę kontaktu |
| Week | ↑ ↓ lub K J, Enter, Esc | Przejdź po rolach, otwórz propozycje, wróć do tej samej roli |
| Planning | Tab, Shift+Tab, X, ?, Esc | Kontrolki, wykonanie zadania, pomoc i powrót zgodnie z kontekstem |

Usunięcie tygodnia przez W na pozycji z datą lub gwiazdką wymaga pokazania konsekwencji. W historii akcje edycji są niedostępne. Skróty planowania obowiązują tylko przy fokusie na zadaniu. W Structured Inbox W i T zachowują wysyłkę do tygodnia i Matrix. Pola edycji, natywny Inbox, IME i kombinacje systemowe zachowują własne klawisze.

Dodać komendy Open weekly planning, Open today, Open weekly review i Plan selected task. Zaktualizować pomoc pod ? i README. Wszystkie akcje dostępne również myszą. Po każdym zapisie zachować fokus po ID, po anulowaniu wrócić do wywołującej kontrolki.

## 8. Dane

### Proponowany kontrakt techniczny

Przed pierwszym zapisem sprawdzić kontrakt na kopii skarbca. Wersjonować dane planowania osobno od schematu projektu. Dane potrzebne do odbudowy planu przechowywać w skarbcu, w konfigurowalnym folderze poza projektami i notatkami tygodniowymi, np. `EMOS/Planning/`. Domyślnie tworzyć pliki dopiero przy zapisie odpowiednich danych.

| Miejsce | Zawartość | Klucz |
| --- | --- | --- |
| `areas.json` | Lista definicji, kolejność, grupa, cele z okresem obowiązywania, próg braku postępu, pauza i archiwizacja | Trwałe `areaId` |
| Właściwości projektu | Opcjonalne `emos_area` z ID, np. `security-leader`. Nazwa wyświetlana pochodzi z definicji | Istniejące `emos_id` |
| `weeks/2026-W51.json` | Wybory tygodnia, oznaczenia Big Rock, dzień, rozstrzygnięcia Q1, pominięcia, plan początkowy i wynik Review | Tydzień ISO, ID zadania lub roli |
| `tasks/<projectId>.json` | Wyłącznie uzupełnione szczegóły zadań — wyjątek Area, osoba, kontakt, blokada, rezerwacja | ID projektu i zadania |
| `events/2026-W51.json` | Zaobserwowane zmiany wykonania, wznowienia i przeniesienia wraz z kontekstem | Unikalne ID operacji i zdarzenia |
| `data.json` wtyczki | Ścieżki, preferencje widoku, mapowanie kolumn, lokalny indeks i operacja w toku | Konfiguracja instalacji |

Wygenerować stały, bezpieczny identyfikator przy tworzeniu Area. Przy kolizji dołączyć losowy sufiks. Po zmianie etykiety zachować ID. Walidować wersje, identyfikatory, unikalność, dozwolone foldery i format dat. Przy braku słownika zachować nieznane ID i pokazać możliwość ponownego powiązania. Nie przypisywać automatycznie po podobieństwie nazw.

Przykład wpisu planu, ze skróconymi ID:

```json
{
  "schema": 1,
  "week": "2026-W51",
  "items": [
    {
      "projectId": "p-portal",
      "taskId": "t-ryzyka",
      "areaAtSelection": "security-leader",
      "bigRock": true,
      "day": "2026-12-17"
    }
  ],
  "skippedAreas": [
    { "areaId": "rte", "reason": "Przegląd zakończony tydzień wcześniej" }
  ]
}
```

Bieżący tytuł, status, priorytet i opis zawsze czytać z indeksu projektu. W planie używać referencji, a w zatwierdzonych raportach zachować historyczny kontekst. Jawnie rozróżnić tydzień zapisu informacji z Inboxa, tydzień planu i tydzień wykonania. Notatka `Tygodnie/2026-W51.md` oraz plan `Planning/weeks/2026-W51.json` mają różne zastosowania.

### Spójność i odzyskiwanie

1. **Indeks.** Dołączyć źródła planowania do obsługi zdarzeń plikowych. Załadować bieżący tydzień i słownik, a starsze okresy indeksować partiami. Wyliczać zaległości również z poprzednich tygodni. Odróżniać wczytywanie danych od rzeczywistego braku postępu.
2. **Tożsamość.** Zadanie bez ID otrzymuje je przy pierwszym planowaniu po potwierdzeniu. Zmiana nazwy lub ścieżki, w tym przeniesienie do Completed, nie gubi powiązań. Brak pliku, brak zadania lub duplikat ID daje „Do sprawdzenia” z drogą do źródła. Nie odtwarzać usuniętego checkboxa automatycznie.
3. **Zapis.** Wykorzystać kolejkę Store i weryfikację Repository. Dla operacji obejmującej kilka plików zapisać osobny rodzaj operacji w Recovery wraz z ID, stanem przed i po. Przy przeniesieniu planu najpierw sprawdzić zapis celu, potem usunąć stare przypisanie. Konflikt zachowuje obie wersje do Compare. Wznowienie ma być bezpieczne po wielokrotnym wywołaniu.
4. **Notes.** Rozszerzyć obecne przekazanie z Inboxa o rodzaj „notatka projektu”. Przy odzyskiwaniu sprawdzić ID projektu, dzień, treść, oczekiwaną liczbę wystąpień i stan pliku. Usuwanie źródła dopiero po weryfikacji. Przy edycji ręcznej zachować kody, własne nagłówki, linki, format list i końce linii.
5. **Historia.** Obserwować przejście otwarte → ukończone zarówno z EMOS, jak i z natywnego Markdowna. Własny zapis i jego zdarzenie z dysku dają jeden wynik. Pierwsze otwarcie starszego projektu nie generuje fikcyjnych ukończeń. Po zmianie podczas wyłączenia wtyczki pokazać niepewną datę i umożliwić potwierdzenie. Zamknięcie projektu nie liczy ponownie jego zadań.
6. **Kopie.** Przed zbiorczym przypisaniem ról lub zmianą formatu pokazać zakres i wykonać kopię. Wycofać tylko pliki nadal zgodne z wynikiem operacji. Po utracie lokalnego indeksu odbudować widoki z projektów i folderu Planning. Przy synchronizacji uwzględnić pliki JSON z tego folderu.

## 9. Wdrożenie

Każdy etap kończy się działającym przebiegiem, testami i osobnym commitem. Kolejność ogranicza ryzyko rozbudowy systemu przed sprawdzeniem, czy pomaga planować.

| Etap | Praca w repozytorium | Warunek zakończenia |
| --- | --- | --- |
| 1. Areas | `areas.ts` — definicje i cykle. `settings.ts`, `model.ts`, `store.ts`, `forms.ts`, `details.ts`, `ui.ts` — konfiguracja, przypisania, etykiety i filtry | Dodać dziewiątą rolę, przypisać istniejący projekt, zmienić nazwę, zarchiwizować i przywrócić. Własne pliki bez Area nadal działają |
| 2. Week | `planning.ts` — stan i wybór działań. `planning-repository.ts` — pliki planu. `planning-view.ts`, `main.ts`, `keyboard.ts` — widok, polecenia i W. Rozszerzyć Recovery | Plan Q1 i wybór działań według Areas w jednym tygodniu. Restart odtwarza wybory i pominięcia |
| 3. Big Rocks i równowaga | Cele okresowe, klawisz B, licznik wybranych działań, utrwalenie początku planu i obserwacja wykonań od pierwszego dnia | Widoczne zaniedbane SEC mimo pięciu wyżej ustawionych spraw FCM. Brak podwójnego zaliczenia |
| 4. Today | Wybór dnia, T i P, filtry Kanbanu, lista decyzji z wczoraj, zmiana tygodnia | To samo zadanie w Week, Today i Kanbanie. Jeden checkbox aktualizuje wszystkie widoki |
| 5. Notes | `forms.ts`, `details.ts`, `model.ts`, `store.ts`, `recovery.ts` — Add to project → Note i dopisek z panelu | Dwie informacje pod jedną datą, zachowany tekst projektu i liczba zadań |
| 6. Delegowanie | Role kolumn, osoba, blokada, F, kontakt w Today, Waiting i filtr osoby | Umówić, przełożyć i zamknąć kontakt z klawiatury, również po zmianie nazwy kolumny |
| 7. Calendar | Opcjonalna data, godziny i link Outlook, oznaczenie minionej rezerwacji | Jedno zadanie w Today mimo rezerwacji i jednoczesnego wyboru ręcznego |
| 8. Review | Raport tygodnia, historia obszarów i ćwiartek, przenoszenie zobowiązań, opcjonalny eksport | Przegląd dwóch tygodni z powtórnym otwarciem zadania, zmianą roli i jednym pominięciem |
| 9. Compact | `ui.ts`, `styles.css`, `settings.ts` — gęstość, zwijanie, dostępność | Na tym samym ekranie mieści się więcej spraw, a puste kolumny i wszystkie polecenia pozostają osiągalne |

**Uwaga integracyjna.** W `ui.ts` i `main.ts` zachować dotychczasowe identyfikatory widoków i poleceń. Obecny kod przypisuje trybom liczby 0–3. Umieścić Planning w pasku przez jawny opis nawigacji z osobnym `emos-planning`. Samo wstawienie elementu w środku tablicy trybów mogłoby zmienić znaczenie Kanbanu i Closed. Przy zmianie filtrów lub danych planu unieważniać również pamięć podręczną wierszy Kanbanu.

**Pierwszy punkt decyzji po etapie 4.** Przez dwa tygodnie sprawdzić, czy podczas planowania zauważam pominięte role, czy wracam do Today i czy kolejny tydzień wymaga przepisywania pracy. Jeśli obsługa zajmuje zbyt dużo czasu, uprościć wybór tygodnia, zanim dojdą kolejne pola. Do drugiego punktu decyzji po etapie 8 wystarcza filtr osoby. Oddzielny moduł People, automatyzacja AI i synchronizacja kalendarza wymagają osobnego uzasadnienia.

## 10. Odbiór

### Próba od poniedziałku do piątku

W Matrix jest pięć projektów FCM przed projektem Security Leader. CRA ma pilny raport, OMTC czeka na decyzję, Personal Development nie ma projektów. Użytkownik przegląda Q1, wybiera raport CRA i dwie sprawy FCM. W pustym planie SEC widzi sugestię z Q2, wybiera ją przez B i planuje na środę. Dla własnego rozwoju tworzy pierwsze działanie albo świadomie pomija tydzień. W środę zaznacza wykonanie w edytorze. W piątek powinien zobaczyć odrębne wyniki CRA, FCM i SEC, a także powód pominięcia. Globalna kolejność Matrix jest taka sama jak w poniedziałek.

### Testy regresji

- [ ] **Konfiguracja** — 0, 1, 8, 9 i 50 Areas. Wyszukiwanie, zmiana kolejności, takie same nazwy, długie skróty, rola bez projektów, archiwizacja i ponowne użycie po przywróceniu.
- [ ] **Dziedziczenie** — zmiana roli projektu aktualizuje bieżące zadania bez wyjątku. Nadpisanie konkretnego zadania liczy się w jednym obszarze. Raport zamkniętego tygodnia pozostaje historyczny.
- [ ] **Okresy** — dwa tygodnie z kotwicą, miesiąc przecinający tydzień, koniec roku ISO, zmiana strefy, niedziela 23.59 i poniedziałek 00.01. Dzień 2027-01-01 należy do 2026-W53.
- [ ] **Plan** — W, B i T w każdej kolejności, cofanie oznaczeń, przenoszenie do kolejnego tygodnia, powtórzenie operacji i konflikt po ręcznej zmianie pliku.
- [ ] **Wyniki** — kilka zwykłych ukończeń przy zerze Big Rocks, przełączanie Done, zakończenie ręczne, zamknięcie projektu, zmiana ćwiartki i wznowienie po zamknięciu Review.
- [ ] **Awaria** — przerwanie po każdym zapisie planu, dwukrotne wznowienie, usunięcie projektu i odbudowa indeksu. Zachować źródło oraz ujawnić konflikt.
- [ ] **Interfejs** — pełny przebieg bez myszy, paleta, anulowanie, fokus po filtrze, polskie znaki, tryb jasny i ciemny, panele 420/680/1280 px. Sprawdzić istniejące skróty W i T w Structured Inbox.
- [ ] **Wydajność** — 500 projektów po 20 zadań oraz 50 Areas. Zmierzyć otwarcie, zmianę filtra i wybór Big Rock. Używać indeksu i aktualizować tylko dotknięte rekordy. Wielkość próbki jest parametrem testu.
- [ ] **Wydanie** — uruchomić `npm run build`, `npm test` i `npm run lint`. Sprawdzić restart oraz ponowne włączenie wtyczki na kopii skarbca. Porównać zmienione pliki Markdown z oryginałami.
