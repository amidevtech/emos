# EMOS · Engineering Manager OS

## Plan rozwoju po wdrożeniu obsługi klawiatury

**Punkt wyjścia** — gałąź `planning`, kod bazowy `f519c39`. Dokument opisuje propozycje do wdrożenia. Punktem odniesienia jest „EMOS - plan implementacji.md” w skarbcu Dev. Numery etapów oznaczają kolejność pracy. Po każdym można zatrzymać rozwój i korzystać z gotowej wersji.

> **Cel produktu** — podczas rozmowy zapisuję informację w kilka sekund. Podczas przeglądu decyduję, co ona zmienia. Na początku tygodnia ustalam oczekiwane wyniki. Rano wybieram, co zrobię sam i do kogo wrócę. Na koniec tygodnia potrafię odtworzyć decyzje, wyniki i otwarte zobowiązania.

**Najmniejsza wersja warta używania** obejmuje wybór zadań na tydzień, ręczne Today oraz zapisanie informacji w projekcie bez tworzenia zadania. Następna iteracja dodaje delegowanie i powrót do spraw. People wymaga oceny makiety z sekcji 7 przed decyzją o implementacji.

### Spis treści

- [1. Ile interfejsu potrzebuje EMOS](#1-ile-interfejsu-potrzebuje-emos)
- [2. Scenariusz od spotkania do piątku](#2-scenariusz-od-spotkania-do-piątku)
- [3. Zbieranie informacji i decyzji](#3-zbieranie-informacji-i-decyzji)
- [4. Weekly Planning i Today](#4-weekly-planning-i-today)
- [5. Delegowanie, blokady i terminy](#5-delegowanie-blokady-i-terminy)
- [6. Przegląd tygodnia i zarządzanie realizacją](#6-przegląd-tygodnia-i-zarządzanie-realizacją)
- [7. People i makieta do oceny przed budową](#7-people-i-makieta-do-oceny-przed-budową)
- [8. Dane i architektura](#8-dane-i-architektura)
- [9. Plan wdrożenia i punkty decyzji](#9-plan-wdrożenia-i-punkty-decyzji)
- [10. Katalog pozostałych pomysłów](#10-katalog-pozostałych-pomysłów)
- [11. Testy odbiorowe i ocena użyteczności](#11-testy-odbiorowe-i-ocena-użyteczności)
- [12. Inspiracje do porównania](#12-inspiracje-do-porównania)

## 1. Ile interfejsu potrzebuje EMOS

| Pytanie użytkownika | Miejsce | Rezultat |
| --- | --- | --- |
| Co usłyszałem, co muszę zapamiętać? | Inbox, Quick capture | Zwykły tekst, lista lub checkbox |
| Co to oznacza dla zespołu? | Structured Inbox | Notatka tygodniowa, aktualizacja projektu, decyzja lub zadanie |
| Który temat ma pierwszeństwo? | Matrix | Ćwiartka i pozycja projektu |
| Co chcę osiągnąć do końca tygodnia? | Planning → Week | Kilka wyników i powiązane zadania |
| Co wykonam dziś i do kogo wrócę? | Planning → Today | Krótka lista działań i kontaktów |
| Co dzieje się z realizacją? | Kanban | Stan zadań, blokady, odpowiedzialność |
| Co domknęliśmy i co wymaga dalszej uwagi? | Planning → Review i Closed | Przegląd, decyzje na kolejny tydzień, historia |

### Budżet interfejsu

- W głównym pasku dodajemy najwyżej **jedną** pozycję — Today. W środku przełącznik Today / Week. Review jest akcją tygodnia. Polecenia palety otwierają każdą perspektywę bezpośrednio.
- Pierwsze otwarcie nadal prowadzi do obecnego widoku EMOS. Użytkownik może później wybrać Today jako ekran startowy.
- Inbox pozostaje natywnym edytorem. Żadne nowe pole podczas zapisu myśli nie jest wymagane. W notatce tygodniowej pozostają daty i listy.
- Pełny Kanban zachowuje wszystkie aktywne projekty, również Q4. Dodatkowe filtry i zagęszczenie są wyborem użytkownika. Matrix zachowuje oszczędne karty, pojedyncze kliknięcie i dwuklik.
- Na karcie pokazujemy najwyżej jeden dodatkowy sygnał wymagający uwagi, np. „Dziś kontakt”. Pozostałe informacje znajdują się w szczegółach. Tekst i ikona uzupełniają kolor.
- Każda nowa czynność ma drogę klawiaturową, widoczną w pomocy `?`. Powtarzalne skróty działają lokalnie. Paleta poleceń pozwala przypisać własne skróty w Obsidianie.
- W ustawieniach pokazujemy opcje używanych funkcji. Funkcja eksperymentalna trafia do głównego produktu dopiero po sprawdzeniu jej na typowym tygodniu pracy.

### Trzy osobne decyzje

**Priorytet** to miejsce projektu w Matrix. **Plan** to tydzień albo dzień, w którym chcę się nim zająć. **Stan wykonania** to kolumna zadania. Przykład — projekt Q2, zadanie zaplanowane na wtorek, obecnie w Delegated. Przesunięcie kontaktu na środę zmienia wyłącznie datę kontaktu. Zmiana priorytetu projektu aktualizuje kolejność na tablicy. Oznaczenie zadania jako wykonane usuwa je z otwartych pozycji planu i uruchamia istniejącą regułę zamknięcia projektu.

## 2. Scenariusz od spotkania do piątku

W poniedziałek 14 grudnia 2026 podczas spotkania zapisuję w Inboxie:

```markdown
- [[Portal]] – klient zaakceptował krótszy formularz
- [ ] Poprosić [[Ola]] o potwierdzenie kosztów
- [ ] Zebrać z zespołem ryzyka wdrożenia
- Do omówienia na 1:1 z [[Ola]] – dyżury w styczniu
```

1. W Structured Inbox pierwszy wpis trafia jako decyzja do Portalu. Dwa kolejne stają się zadaniami w istniejącym projekcie. Ostatni zapisuję w notatce tygodniowej z linkiem do osoby.
2. W Matrix ustawiam Portal w Q2. W Week wybieram wynik „Mamy decyzję o terminie wdrożenia” i wiążę go z zadaniami. Zbieranie ryzyk planuję na środę.
3. Po wysłaniu prośby przesuwam koszty do Delegated. Wskazuję Olę i czwartek jako dzień kontaktu. Piątek pozostaje ostatecznym terminem decyzji.
4. W środę widzę zebranie ryzyk w Today. W czwartek widzę kontakt z Olą tylko wtedy, gdy sprawa pozostaje otwarta. Jeżeli odpowiedź już przyszła, zapisuję wynik w projekcie.
5. W piątek w Review potwierdzam osiągnięcie wyniku albo przenoszę konkretne otwarte zobowiązanie. Po podglądzie mogę dopisać podsumowanie tygodnia do Markdowna.

**Warunek odbioru** — wykonuję tę ścieżkę bez myszy. Każde zadanie ma jeden checkbox źródłowy. Po restarcie i zmianie nazwy projektu potrafię przejść z planu do właściwego miejsca. Informacja ze spotkania pozostaje czytelna również przy wyłączonej wtyczce.

## 3. Zbieranie informacji i decyzji

### 3.1. Dziennik projektu

Obecnie `Add to project` prowadzi do utworzenia zadania lub grupy zadań. Rozszerzamy ten sam formularz o wybór **Task / Note / Decision**. Task pozostaje domyślną ścieżką dla checkboxów. Przy zwykłej informacji pokazujemy propozycję Note. Nazwę projektu można wyszukać po fragmencie tytułu, nazwie pliku i aliasie. Identyczne nazwy rozróżnia katalog i ćwiartka.

Przykład w pliku projektu:

```markdown
## Notes

Cel i kontekst projektu.

## Journal

### 2026-12-14

- **Decyzja** — klient zaakceptował krótszy formularz.
- [[Ola]] potwierdzi koszt do piątku.

## Tasks
```

- Dziennik powstaje przy pierwszym dopisku. Bloki projektu z istniejących wersji, w tym polskie nagłówki, pozostają obsługiwane. Własną sekcję o kolidującej nazwie wykrywamy w podglądzie.
- Pierwsza data pochodzi z chwili przechwycenia. W formularzu można ją skorygować, szczególnie po imporcie lub pracy z wyłączoną wtyczką. Zachowujemy podpunkty, linki i treść wielowierszową.
- W szczegółach pokazujemy ostatnie wpisy z możliwością rozwinięcia historii i otwarcia sekcji w edytorze. Checkbox w dzienniku nie zwiększa licznika Tasks.
- Rozszerzamy parser `model.ts` i operacje w `store.ts`. W `recovery.ts` rozróżniamy wynik typu dziennik od zadania. Ponowienie po przerwaniu sprawdza projekt, dzień, treść, oczekiwaną liczbę wystąpień i zapisany wynik. Niejednoznaczność prowadzi do Compare.
- **Odbiór** — dodanie dwóch identycznych informacji jako dwóch świadomych decyzji zachowuje obie. Wznowienie pojedynczego transferu daje jeden wpis. Stan zadań i pozycja w Matrix pozostają zgodne ze stanem sprzed transferu.

### 3.2. Mniej kliknięć w Inboxie

| Usprawnienie | Pierwsza realizacja | Sprawdzenie |
| --- | --- | --- |
| Wybór projektu | Wyszukiwanie i ostatnie cele, strzałki i Enter, pełna ścieżka przy remisie | Dwa projekty o tej samej nazwie trafiają do właściwych plików |
| Zaznaczenie z notatki | Komenda edytora kopiuje zaznaczenie z linkiem do notatki i najbliższego nagłówka | Oryginał pozostaje w miejscu, działają względne linki |
| Quick Add Task | Komenda wyboru projektu i wpisania zadania, domyślnie TODO | Można dodać zadanie bez przechodzenia do Kanbanu |
| Kolejka przeglądu | Opcjonalne sortowanie po dacie pierwszego rozpoznania, domyślnie kolejność dokumentu | Sortowanie widoku nie przestawia tekstu w pliku |
| Wiele wpisów | Zaznaczanie kart, podgląd docelowych dni i liczby operacji, najpierw wysyłka do tygodnia | Wpisy z niedzieli i poniedziałku trafiają do odrębnych tygodni |
| Jeden projekt z kilku myśli | Podgląd tytułu, notatek i checkboxów przed połączeniem | Po błędzie można wznowić pozostałe wpisy bez duplikatów |
| Cofnij | Jedna ostatnia operacja z weryfikacją wersji obu plików | Późniejsza ręczna zmiana wywołuje porównanie zamiast nadpisania |

Operacje zbiorcze dopiero po sprawdzeniu dziennika i odzyskiwania. Zapisać plan partii z listą ID, wersją źródła i punktem wznowienia. Po każdej pozycji odświeżyć indeks. Przy konflikcie zatrzymać pozostałą część i podać liczbę pozycji zakończonych oraz oczekujących.

### 3.3. Sugestie lokalne

Najpierw jawny link do projektu, potem jednoznaczna nazwa lub alias, na końcu dopasowanie tekstowe. Przy remisie pokazujemy wybór. Podobny tytuł zadania daje link do sprawdzenia duplikatu. Zwroty „czekam na” i „ma dać znać” proponują oczekiwanie. Przy „jutro” wyświetlamy konkretną datę względem dnia zapisu. Użytkownik zatwierdza propozycję. Analizujemy tekst poza kodem i cytowanymi przykładami. Można wyłączyć podpowiedzi.

## 4. Weekly Planning i Today

### 4.1. Tydzień — wynik, zobowiązania i wolne miejsce

```text
Today    [Week]                  ‹ 14–20 grudnia · W51 ›    Review

Wyniki tygodnia                               Plan tygodnia
1  Decyzja o terminie wdrożenia               Pon  ·  potwierdzić zakres
   Portal · Q2                                Wt   ·  —
   ☐ Zebrać ryzyka                            Śr   ·  zebrać ryzyka
   ☐ Uzyskać wycenę                           Czw  ·  kontakt z Olą
                                              Pt   ·  decyzja o terminie
2  Gotowy plan dyżurów
   Zespół · Q2                                Bez dnia
   ☐ Sprawdzić dostępność                     ☐ Sprawdzić dostępność

[Dodaj wynik]    [Wybierz zadania]            [Przejdź do dziś]
```

1. Otwórz bieżący tydzień ISO. Na początku kolejnego pokaż niedomknięte sprawy z poprzedniego. Każda ma wybór „zaplanuj”, „zostaw w backlogu” lub „zakończ”.
2. Określ do trzech sugerowanych wyników, np. „Zespół ma decyzję o terminie”, z opcjonalnym linkiem do projektu. Wynik może obejmować kilka zadań. Ukończenie ostatniego zadania sugeruje sprawdzenie wyniku.
3. Wybierz zadania z pełnego backlogu posortowanego jak Matrix. Pokaż projekt, status i istniejącą datę. Zadanie można przydzielić do tygodnia bez wskazania dnia.
4. Przypisz konkretny dzień klawiaturą przez wybór daty albo przeciągnięciem. Widok obejmuje też weekend. Na małej szerokości dni są pionową listą.
5. Przeniesienie do innego tygodnia pokazuje konsekwencję dla poprzedniego planu. Plan ma jedną bieżącą pozycję zadania i osobną historię świadomie zamkniętych przeglądów.
6. Na początek obciążenie pokazujemy liczbą zaplanowanych działań dziennie. Długość spotkań i szacunki czasu dodajemy dopiero, gdy użytkownik faktycznie potrzebuje planowania godzinowego.

**Wariant minimalny** — lista tego tygodnia, wybór dnia, usunięcie z planu, przejście do projektu. Wyniki jako krótkie opcjonalne wiersze. Pełny układ kalendarzowy może poczekać.

### 4.2. Today — start i zamknięcie dnia

```text
[Today]    Week                       Czwartek, 17 grudnia

Najważniejsze  1/3
  ✓  Potwierdzić zakres                         Portal   Q2
  ☐  Przygotować rekomendację                   Portal   Q2

Wymaga kontaktu
  ☐  Ola · uzyskać wycenę                  kontakt dziś   → szczegóły

Pozostałe na dziś
  ☐  Rozesłać ustalenia                         Zespół   Q2

[Zaplanuj z tygodnia]                            [Zakończ dzień]
```

- **Pierwszy etap** — ręcznie wybieram zadanie z Week lub Kanbanu. „Na dziś” działa także bez planu tygodniowego. Wybór Top 3 jest dobrowolny. Przy czwartej pozycji użytkownik wybiera zamianę lub zostawia ją na zwykłej liście.
- **Po dodaniu dat** — wyliczamy otwarte zadania z planem na dziś, przekroczonym terminem, terminem na dziś lub należnym kontaktem. Widok Doing jest zwijaną sugestią. Obowiązuje jedna pozycja na ID. Priorytet wyświetlenia to Top 3, wymagany kontakt, pozostałe. Zaległy termin jest widoczny również w Top 3.
- Ręczna kolejność dotyczy Top 3. Pozostałe zadania sortujemy według zaległości, Matrix i kolejności w pliku. Zakończenie w Today wykonuje tę samą operację co checkbox w Kanbanie.
- Niewykonane wczorajsze pozycje trafiają do krótkiej sekcji „Do decyzji”. Użytkownik może przełożyć, przeplanować na tydzień lub usunąć samą datę planu. Bez automatycznego przepisywania terminów.
- „Zakończ dzień” pokazuje otwarte działania i kontakty. Wyjście w połowie przeglądu zachowuje potwierdzone wybory. O północy oraz po wybudzeniu urządzenia widoki przeliczają dzień lokalny.
- **Klawiatura** — komendy Open today, Plan week, Plan selected task. Strzałki i J/K na listach, Enter otwiera szczegóły, X przełącza zadanie, Esc wraca do miejsca wyboru. Na karcie Kanbanu proponowany klawisz P otwiera mały wybór dnia. Sprawdzić kolizje w danym widoku przed rezerwacją klawisza.

**Odbiór** — jedno zadanie zaplanowane, oznaczone jako ważne i z terminem dziś występuje raz. Ukończenie z dowolnego widoku aktualizuje pozostałe. Przełożenie dnia zachowuje status, priorytet i deadline. Zamknięty projekt znika z aktywnego planu. Ponowne otwarcie zachowuje wykonane checkboxy.

## 5. Delegowanie, blokady i terminy

### 5.1. Daty o odrębnym znaczeniu

| Pole | Pytanie | Zachowanie |
| --- | --- | --- |
| Scheduled | Kiedy zajmę się pracą? | Dzień lub tydzień bez dnia. Zmiana przez planowanie |
| Deadline | Do kiedy wynik musi być gotowy? | Widoczny niezależnie od planu, ostrzeżenie po przekroczeniu |
| Follow up | Kiedy mam sprawdzić sprawę? | Pokazuje się w kontaktach, aż potwierdzę kontakt, przełożę lub zamknę zadanie |
| Snooze until | Kiedy chcę ponownie zobaczyć temat? | Ukrywa w zwykłej kolejce przeglądu. Pełny backlog, zaległe terminy i wymagane kontakty pozostają dostępne |

Przykład — proszę o dane w poniedziałek, wracam po odpowiedź w środę, przygotowuję rekomendację w czwartek, deadline wypada w piątek. Każdą datę można wyczyścić. Przy planie po terminie pokazujemy ostrzeżenie i pozostawiamy decyzję użytkownikowi.

### 5.2. Zachowania kolumn

Aktualne kolumny mają trwałe ID. W ustawieniach można przypisać opcjonalną rolę do ID. Zmiana etykiety, tłumaczenie i przesunięcie kolumny nie wpływają na działanie reguły.

| Rola | Domyślna kolumna | Szczegóły |
| --- | --- | --- |
| Zwykła | TODO i nowe kolumny | Brak dodatkowego formularza |
| Delegowanie | Delegated | Odpowiedzialny, data przekazania, kontakt kontrolny |
| Planowanie | Calendar | Szybki wybór dnia i terminu |
| Realizacja | Doing | Początek etapu, opcjonalny miękki limit pracy w toku |
| Blokada | Pending | Powód, zależność lub osoba, od kiedy czekam, kontakt |
| Zakończenie | Done | Data ukończenia, wyciszenie aktywnych kontaktów |

- W istniejącej konfiguracji pokazać podgląd sugerowanych ról do zatwierdzenia, szczególnie gdy użytkownik zmienił nazwy. TODO i Done pozostają stałe. Po usunięciu kolumny dotychczasowe zadania nadal wpadają do TODO, daty i historia pozostają dostępne.
- Po przeniesieniu zadania do Delegated lub Pending pokazać opcjonalną akcję „Uzupełnij szczegóły” dostępną skrótem. Przeciąganie i Shift+strzałka kończą się od razu. Formularz można otworzyć później.
- Wymagany kontakt ma akcje „Ponów w…”, „Otrzymano odpowiedź”, „Dopisz informację” i „Otwórz zadanie”. Otrzymanie odpowiedzi usuwa bieżące przypomnienie i pozwala wybrać dalszy status. Ukończenie zadania wymaga osobnej decyzji.
- Zmiana z Delegated na Pending zachowuje osobę i kontakt. Przy wyjściu z oczekiwania można zakończyć lub pozostawić kontakt. Po wznowieniu z Done dawna data wymaga potwierdzenia przed ponownym przypomnieniem.
- Pierwsza wersja pokazuje przypomnienia w EMOS po otwarciu lub powrocie do aplikacji. Ewentualne powiadomienia systemowe wymagają osobnego ustawienia i testu duplikatów po wybudzeniu.
- **Odbiór** — zadanie w kolumnie o własnej nazwie trafia do kontaktów w odpowiednim dniu. Przesunięcie projektu w Matrix zachowuje osobę i daty. Zmiana jednego zadania nie zmienia wieku pozostałych.

## 6. Przegląd tygodnia i zarządzanie realizacją

### 6.1. Weekly Review

Uruchamiany przez polecenie lub przycisk w Week. Użytkownik może przejść do dowolnego kroku i wrócić później.

| Krok | Co pokazuje EMOS | Decyzja |
| --- | --- | --- |
| 1. Inbox | Pozostałe wpisy z datą rozpoznania | Przetwórz, przełóż lub pomiń |
| 2. Wyniki | Zadeklarowane wyniki, zakończone zadania, zamknięte i ponownie otwarte projekty | Osiągnięty, częściowy, przeniesiony, zrezygnowano |
| 3. Zobowiązania | Zaległe terminy, delegacje bez daty kontaktu i blokady | Wskaż kolejny kontakt, odblokuj, zamknij |
| 4. Projekty | Brak następnego kroku, brak aktywności, gotowe do zamknięcia | Dodaj krok, zmień ćwiartkę, zamknij lub odłóż |
| 5. Następny tydzień | Niezrealizowane działania i wybrane priorytety Q1/Q2 | Wybierz zadania i dni, zachowaj miejsce na sprawy bieżące |
| 6. Podsumowanie | Podgląd tekstu z linkami | Skopiuj lub świadomie dopisz do notatki tygodniowej |

Przykładowy fragment opcjonalnego podsumowania:

```markdown
## Weekly Review

### Wyniki
- [[Portal]] – decyzja o terminie podjęta. Ryzyko opisane w projekcie.

### Otwarte sprawy
- [[Ola]] – potwierdzenie obsady dyżuru, kontakt 2026-12-21.

### Następny tydzień
- Potwierdzić plan wdrożenia z zespołem.
```

Publikacja w tygodniu jest oddzielną operacją. Zachować sekcję Inbox Brain Dump, daty, treści ręczne i końce linii. Ponowne wywołanie porównuje istniejącą sekcję, pokazuje różnice i pozwala skopiować nowy tekst. Po zmianie ręcznej domyślnie zachować wersję użytkownika. Przy braku historii pokazać „brak danych” zamiast przypisywać dawnym zadaniom bieżącą datę.

### 6.2. Next Action, filtry i oszczędność miejsca

- **Następny krok** — jedno opcjonalnie wskazane zadanie na projekt. Gdy brak wyboru, zasugerować pierwsze dostępne z Doing lub TODO według pliku. Zablokowane, delegowane i zaplanowane na przyszłość wymagają osobnego rozpatrzenia. Po zakończeniu ponownie przeliczyć propozycję.
- **Filtry** — zacząć od Wymaga kontaktu, Bez kroku i Gotowe do zamknięcia. Dopiero po powtarzalnym użyciu dodać zapisywanie filtrów po ćwiartce, kolumnie, osobie, terminie i tekście. Widoczny filtr, liczba wyników i jedno „Wyczyść”. Matrix blokuje zmianę kolejności przy ukrytych wynikach.
- **Wiek i brak ruchu** — czas od wejścia do kolumny oraz czas od ostatniej istotnej zmiany projektu liczyć osobno. Samo przestawienie rankingu i automatyczna migracja pliku nie odmładzają zadań. Próg przeglądu, np. 14 dni, jest konfigurowalny. Dla projektu czekającego do uzgodnionego dnia najpierw uwzględnić tę datę.
- **Limit Doing** — po przekroczeniu własnego limitu pokazać liczbę pozycji w nagłówku i skrót do filtra. Zmiana statusu pozostaje dostępna. Pominąć ten element w pierwszej wersji, jeżeli Doing jest rzadko używane.
- **Compact Kanban** — mniejsze odstępy, przyciski pomocnicze przy najechaniu i fokusie, zwijanie projektów na desktopie, zbiorczy licznik Done. Przy identycznym tytule pojedynczego zadania i projektu pokazać krótką kartę z checkboxem oraz pełną dostępną nazwą. Po zmianie tytułu lub dodaniu kolejnego zadania wraca zwykły wiersz.
- **Puste kolumny** — opcjonalnie zwinięte do wąskiego nagłówka, rozwijane przy przeciąganiu i ruchu z klawiatury. Kolejność Shift+←/→ nadal wynika z ustawień. W trybie Focus pokazujemy jeden wybrany projekt. Esc przywraca wcześniejszy widok, pozycję przewijania i fokus.

**Odbiór** — w szerokościach 420, 680 i 1280 px oraz z własnym układem pięciu kolumn da się otworzyć zadanie, przenieść do pustej kolumny i przywrócić z Done. Sprawdzić również oba motywy, długie polskie nazwy i skalowanie tekstu. Zmierzyć liczbę widocznych wierszy przed i po zmianie przy tych samych wymiarach okna.

## 7. People i makieta do oceny przed budową

**Hipoteza** — przed spotkaniem 1:1 chcę w kilkanaście sekund odnaleźć zobowiązania, tematy do rozmowy i wcześniejsze ustalenia. Najtańszy eksperyment to filtr osoby otwierany w istniejącym prawym panelu. Wszystkie dane w przykładzie są fikcyjne.

```text
┌──────────────────────────────────────────┐
│ ← Portal                         [Esc]   │
│ Ola Kowalska                 Otwórz profil│
│                                          │
│ WYMAGA KONTAKTU                       1  │
│ ☐ Potwierdzić wycenę       dziś · Portal │
│   [Odpowiedź]  [Przełóż]                 │
│                                          │
│ PRZEKAZANE                            1  │
│ ☐ Plan zastępstw          22.12 · Zespół │
│                                          │
│ NA ROZMOWĘ                               │
│ • Dyżury w styczniu          ↗ W51, 14.12│
│                                          │
│ OSTATNIE USTALENIA                       │
│ 10.12  Termin próbnego wdrożenia ↗ Portal│
│                                          │
│ [Dodaj temat]            [Kopiuj agendę] │
└──────────────────────────────────────────┘
```

**Trzy poziomy decyzji**

1. Filtr „Odpowiedzialny” i link do istniejącej notatki osoby wystarczają, jeśli potrzebujesz wyłącznie kontroli delegacji.
2. Panel powyżej warto uruchomić, gdy przygotowanie 1:1 wymaga także szukania w dziennikach i tygodniach. Ograniczyć zakres do folderów EMOS i jawnie wybranych źródeł. Wzmianka, odpowiedzialność i temat na agendę to trzy różne relacje.
3. Osobną zakładkę rozważyć dopiero przy codziennym przełączaniu między wieloma osobami. Przez dwa spotkania sprawdzić, czy panel odnalazł potrzebne sprawy, czy pokazał fałszywe przypisania i czy zaoszczędził otwierania plików.

Rozwiązywać link osoby względem pliku źródłowego przez Obsidian. Przy dwóch osobach o tym samym imieniu pokazać ścieżki do wyboru. Agenda do skopiowania zawiera wyłącznie zaznaczone pozycje i ma podgląd. Prywatne refleksje pozostają w źródłowej notatce. Gdy brak profilu, wystarcza etykieta wpisana ręcznie.

## 8. Dane i architektura

### 8.1. Gdzie zapisywać informacje

To proponowany kontrakt do sprawdzenia na kopii skarbca. Celem jest odtworzenie planu z plików także po utracie lokalnego indeksu.

| Dane | Źródło prawdy | Odtwarzanie |
| --- | --- | --- |
| Treść Inboxa, notatki tygodniowe | Istniejące pliki Markdown | Parser obecnych formatów. Korekta daty przy przekazaniu |
| Nazwa, notatka, decyzje, checkboxy, stan i kolejność projektu | Plik projektu | H1, sekcje, właściwości i istniejące ID |
| Tydzień, wyniki, wybrane działania, dni i Top 3 | Oddzielny plik Markdown w konfigurowalnym folderze planów, np. `EMOS/Plans/2026-W51.md` | Linki do bloków zadań, sekcje tygodnia i dni. Plik powstaje po pierwszej decyzji |
| Osoba, termin, data kontaktu, powód blokady | Opcjonalna sekcja szczegółów w pliku projektu, poza blokiem Tasks | Wiersze powiązane z ID zadania. Brak sekcji jest poprawny |
| Historia zmian istotnych dla Review | Opcjonalny lokalny dziennik zdarzeń w folderze technicznym poza katalogiem projektów | Odczyt według czasu i ID. Plan oraz bieżące zadania działają także bez historii |
| Układ, gęstość, zapisane filtry, mapowanie ról | Konfiguracja wtyczki z wersją i eksportem | Przywracanie po podglądzie, ostrzeżenie o nieznanej kolumnie |
| Indeks i operacje w toku | Obecny lokalny mechanizm indeksowania i odzyskiwania | Odbudowa widoków z plików. Operacje w toku sprawdzane przed kolejnym zapisem |

**Przykładowy plik planu**, przeznaczony także do ręcznego czytania. Link kieruje do istniejącego identyfikatora bloku. Użyto skróconych ID dla czytelności.

```markdown
# 2026-W51

## Wyniki
- Decyzja o terminie wdrożenia — [[Portal]]

## Bez dnia
- [[Dyżury#^emos-456|Sprawdzić dostępność]]

## 2026-12-16
- ★ [[Portal#^emos-123|Zebrać ryzyka]]
```

Treść linku jest podpisem. Aktualny tytuł, stan i kolor pochodzą z indeksu projektu. Wczytując link, wyszukujemy pełne ID również po zmianie nazwy lub przeniesieniu do Completed. Nierozwiązany link pozostaje widoczny jako „Do sprawdzenia”. Identyczne tytuły nie stanowią podstawy do automatycznego połączenia. Zadaniu bez ID nadać je po potwierdzeniu przy pierwszym planowaniu.

**Przykład szczegółów w projekcie**

```markdown
## Follow-up

### [[#^emos-789|Uzyskać wycenę]]
- Odpowiedzialny — [[Ola]]
- Kontakt — 2026-12-17
- Termin — 2026-12-18
- Blokada — czekamy na ofertę dostawcy
```

Przed wdrożeniem sprawdzić obsługę nagłówków z linkami w edytorze, wyszukiwaniu i eksportach. Nowe sekcje umieszczać poza zarządzaną listą checkboxów. Rozdzielić rozpoznawanie Notes, Journal, Follow-up i Tasks, aby edycja jednej sekcji nie nadpisywała pozostałych. Zapewnić odczyt starych schematów i podgląd migracji z kopią, jeżeli zmiana wymaga nowej wersji schematu.

### 8.2. Kolejność zapisu i odporność

1. **Daty.** Dzień planu jest lokalną datą kalendarzową `YYYY-MM-DD`. Chwila zdarzenia zawiera przesunięcie strefy. Numer tygodnia wylicza istniejąca funkcja ISO. Plan przechowuje przypisaną datę nawet po zmianie strefy. Week i Today korzystają z jednego zegara przekazywanego w testach.
2. **Indeks.** Kluczem działania jest ID projektu i ID zadania. Widoki są wynikiem połączenia indeksu projektów z planem i szczegółami. Wczytywać bieżący tydzień, poprzedni z niedomkniętymi sprawami i wybrany tydzień. Przy starcie odbudowywać mały indeks wszystkich planów partiami, aby wykryć wcześniejsze zaległości. Późniejsze odczyty ograniczyć do zmienionych plików.
3. **Zapis.** Rozszerzyć istniejącą kolejkę i kontrolę wersji. Przeplanowanie między tygodniami jest operacją wieloplikową. Zapisać zamiar, zweryfikować nowy wpis i dopiero potem usunąć poprzedni. Dodać katalog planów do listy dozwolonych celów, uwzględnić rozłączne ścieżki i osobny rodzaj operacji w Recovery. Zmiana planu nie może uruchomić usuwania źródła z Inboxa.
4. **Konflikty.** Przy dwóch aktywnych terminach planu tego samego zadania pokazać obie daty i źródła do wyboru. Po zmianie ręcznej edytor ma pierwszeństwo. Operacje zapisują minimalny zakres, z zachowaniem CRLF, własnego YAML, komentarzy i przykładów kodu.
5. **Historia.** Rejestrować obserwowane przejścia statusów, zamknięcie, ponowne otwarcie i wyniki przeglądu. Zapisać ID zdarzenia, zadania i projektu, poprzedni oraz nowy stan, datę i rodzaj operacji. Po wznowieniu użyć tego samego ID. Wykonanie i późniejsze odznaczenie pokazujemy jako dwa zdarzenia. W podsumowaniu oddzielić zadania ponownie otwarte. Dla zmiany wykrytej po wyłączeniu wtyczki czas obserwacji jest przybliżony.
6. **Przenośność.** Eksport ustawień obejmuje definicje kolumn, ich role i filtry. Przy imporcie porównać ID kolumn i wyświetlić kolizje. Oddzielić od ustawień robocze dzienniki odzyskiwania. Zapewnić możliwość wyłączenia historii i usunięcia jej przez świadomy wybór użytkownika.

### 8.3. Podział pracy w repozytorium

| Obszar | Zakres |
| --- | --- |
| `src/model.ts`, `src/inbox.ts`, `src/rapid-log.ts` | Stabilne ID, rozpoznawanie sekcji i zachowanie istniejących formatów |
| Proponowane `src/planning.ts` i `src/plan-file.ts` | Czyste reguły dnia i tygodnia, parser, serializacja oraz rozpoznawanie konfliktów |
| `src/store.ts`, `src/repository.ts`, `src/recovery.ts` | Integracja z kolejką, kontrola ścieżek, wznowienie i cofanie |
| `src/ui.ts`, `src/details.ts`, `src/forms.ts` | Dziennik, wybór celu, kompaktowe karty, edycja dat i delegacji |
| Proponowany `src/planning-view.ts` | Jedna perspektywa z Today i Week. Review jako panel uruchamiany na żądanie |
| `src/main.ts`, `src/keyboard.ts`, `src/settings.ts` | Rejestracja poleceń, skróty, mapowanie ról, ustawienia wyglądu |
| `tests/` | Przykładowe dokumenty, testy reguł, konflikty i awarie na każdym etapie |

W pierwszej iteracji zbudować pionowy przebieg „wybierz zadanie → zaplanuj → zobacz w Today → ukończ → odtwórz po restarcie”. Wydzielać kolejne moduły wraz z funkcją, która ich potrzebuje.

## 9. Plan wdrożenia i punkty decyzji

Rozmiary są względne. **S** to zmiana jednego widoku lub formularza, **M** obejmuje model i kilka widoków, **L** wymaga nowego formatu, odzyskiwania lub integracji. Każdy etap ma samodzielny rezultat.

| Etap | Zakres i zależności | Odbiór i decyzja o następnym kroku |
| --- | --- | --- |
| 0 · klawiatura | Wdrożone w `f519c39`. Pomoc pod ?, obsługa tablic, formularzy i panelu | Przejść w docelowym Obsidianie od wpisu do zamknięcia oraz ponownego otwarcia. Zapisać kolizje skrótów |
| 1A · Today i Week, L | Plik tygodnia, odnośniki do zadań, wybór dnia, usunięcie z planu, Top 3. Zależność od obecnego indeksu i odzyskiwania | Zaplanować rzeczywisty tydzień. Przez pięć dni używać Today i sprawdzić, czy lista poranna jest wystarczająca |
| 1B · Journal, M | Wyszukiwanie celu, Note / Decision, korekta daty. Niezależne od 1A | Przetworzyć notatkę ze spotkania z informacją, decyzją i dwoma zadaniami. Powstają dokładnie dwa zadania |
| 1C · wygoda, S | Opcjonalna gęstość, zwijanie wierszy, polecenia przekazania zaznaczenia i szybkiego dodania zadania | Porównać liczbę kroków oraz czytelność małego projektu i projektu z 20 zadaniami |
| 2 · delegacje, M | Role kolumn, kontakt, termin, blokada, widok kontaktów w Today. Wymaga 1A | Przełożyć kontakt, uzyskać odpowiedź i zakończyć zadanie. Zmienić nazwę kolumny i powtórzyć |
| 3 · przegląd, L | Historia, wyniki tygodnia, projekty bez kroku, opcjonalne podsumowanie i przenoszenie wybranych działań. Wymaga 1A i 2 | Przejść przez dwa tygodnie, w tym ponowne otwarcie projektu oraz powtórną publikację podsumowania |
| 4 · eksperymenty, S–M | Po obserwacji użycia wybrać jeden problem — People, Snooze, sugestie, filtr lub praca zbiorcza | Porównać z prostszym rozwiązaniem. Zachować tylko funkcje, do których użytkownik wraca |
| 5 · rozszerzenia, L | Integracje i zaawansowane operacje z sekcji 10 | Osobny zakres, próbka danych, podgląd i droga wycofania dla każdego rozszerzenia |

**Proponowany punkt zatrzymania** — po etapie 2 sprawdzić, czy EMOS wystarcza do codziennej pracy. Etap 3 wnosi wartość, jeśli piątkowe podsumowanie nadal wymaga ręcznego odtwarzania wydarzeń. People pozostaje propozycją do decyzji.

## 10. Katalog pozostałych pomysłów

| Pomysł | Kiedy warto wrócić | Najmniejsza wersja i warunek odbioru |
| --- | --- | --- |
| Przenieś zadanie | Powtarza się przypisanie do złego projektu | Komenda z wyborem celu i podglądem. Zachować ID zadania, kontekst, plan i linki. Sprawdzić awarię pomiędzy zapisami |
| Połącz projekty | Powstają duplikaty jednego tematu | Wybrać projekt docelowy, porównać notatki i zadania, wykonać kopię, zachować link ze starego pliku. Odwracalność sprawdzić na kopii skarbca |
| Szablony projektów | Powtarza się ta sama lista kroków | Jeden szablon Markdown dla wdrożenia lub rekrutacji. Każda instancja otrzymuje własne ID |
| Zadania cykliczne | Regularnie tworzysz tę samą czynność | Reguła tygodniowa z podglądem kolejnej daty. Ponowienie po restarcie tworzy jedno wystąpienie |
| Zależności | Powody blokad wielokrotnie wskazują inne zadanie | Link „czeka na”, wykrywanie cyklu i sugestia wznowienia po zakończeniu poprzednika |
| Układy pracy | Codziennie odtwarzasz te same panele | Polecenie Matrix + Kanban obok siebie z zapamiętaniem poprzedniego układu. Zachować otwarte notatki |
| Obsidian Bases | Potrzebujesz przekroju projektów po właściwościach | Opcjonalny przykładowy widok po stanie, dacie i ćwiartce z istniejących właściwości YAML |
| Telefon i dotyk | Często zapisujesz sprawy poza komputerem | Najpierw test zwykłego Inbox.md i synchronizacji. Potem responsywny Today i menu dotykowe. Przed zmianą deklaracji platformy sprawdzić wszystkie używane API |
| Outlook / Google Calendar | Często przepisujesz plan do kalendarza | Zacząć od ręcznego eksportu wybranego bloku czasu do ICS. Test strefy czasowej i ponownego eksportu. Synchronizację dwukierunkową projektować osobno |
| Import Miro | Pozostaje aktywna tablica wymagająca migracji | Próbny import z eksportu, mapowanie wierszy i kolumn, podgląd liczby obiektów. Drugi import tej samej próbki wykrywa duplikaty |
| AI i automatyzacje | Reguły lokalne regularnie zawodzą | Najpierw ocenić lokalne dopasowanie na anonimowej próbce. Opcjonalne streszczenie wybranych wpisów z odnośnikami do źródeł, podglądem zakresu i akceptacją. Wysyłka poza urządzenie wymaga oddzielnej konfiguracji |
| Rozbudowane raporty | Prosty Review nie odpowiada na konkretne pytanie | Jedna miara na próbę, np. czas oczekiwania na odpowiedź. Pokazać zakres danych i braki. Liczba wykonanych zadań nie służy do oceniania pracowników |

## 11. Testy odbiorowe i ocena użyteczności

### Przed każdym wydaniem

- [ ] Przejść scenariusz z sekcji 2 klawiaturą i myszą. Sprawdzić anulowanie każdego formularza, powrót fokusu i przełączanie paneli. W zwykłym Inboxie sprawdzić polskie znaki, linki, zaznaczenie tekstu i skróty edytora.
- [ ] Sprawdzić pusty skarbiec, projekt bez zadań, pojedyncze zadanie, projekt wielozadaniowy, własne kolumny, pliki starszego schematu i brakujące ID.
- [ ] Sprawdzić niedzielę 23:59, poniedziałek 00:01, zmianę strefy oraz przełom roku. 1 stycznia 2027 należy do 2026-W53, 4 stycznia do 2027-W01.
- [ ] Przerwać każdy zapis wieloplikowy po kolejnych krokach, wznowić dwukrotnie, zmienić cel ręcznie i zasymulować brak praw zapisu. Sprawdzić brak utraconego źródła i brak zdublowanych operacji.
- [ ] Sprawdzić zamknięcie, ręczne odznaczenie, ponowne otwarcie, przeniesienie do Completed, zmianę nazwy, usunięcie pliku i odtworzenie indeksu.
- [ ] Porównać pliki przed i po zapisie poza zmienianym fragmentem. Szczególnie chronić wpisy tygodniowe bez znaczników, nagłówki, linki względne, kod, YAML oraz ręczne dopiski.
- [ ] Na 500 projektach po 20 zadań zmierzyć czas otwarcia, zmiany statusu i wyszukania. Oddzielić koszt odczytu od tworzenia widoku. Wirtualizację wierszy wprowadzić przy potwierdzonym problemie z renderowaniem, zachowując nawigację klawiaturą.
- [ ] Uruchomić build, testy i lint. Sprawdzić jasny i ciemny motyw oraz pełny cykl wyłączenia i ponownego włączenia wtyczki w testowym skarbcu.

### Po tygodniu używania

Porównać kilka takich samych czynności przed i po wdrożeniu. Wystarczy krótka ręczna notatka w piątek.

| Pytanie | Co sprawdzić |
| --- | --- |
| Czy szybciej zaczynam dzień? | Czas od otwarcia EMOS do wybrania pierwszego działania |
| Czy przechwytuję informacje bez dodatkowej pracy? | Liczba kroków od zaznaczenia fragmentu do wpisu i od wpisu do aktualizacji projektu |
| Czy plan jest realny? | Ile pozycji z Today codziennie przenoszę i dlaczego |
| Czy pilnuję zobowiązań? | Liczba spraw, do których miałem wrócić i które przeoczyłem |
| Czy system staje się zbyt rozbudowany? | Które pola pomijam, które widoki otwieram odruchowo, co muszę wpisywać drugi raz |

Jeśli funkcja tworzy drugi obowiązek aktualizacji, uprościć ją przed dodaniem następnej. Jeżeli po tygodniu planowanie sprowadza się do ręcznego kopiowania Kanbanu, ograniczyć Week do wyboru wyników i odnośników do zadań.

## 12. Inspiracje do porównania

- [Things — Today i Upcoming](https://culturedcode.com/things/support/articles/4001304/) oraz [Todoist — plan tygodnia](https://www.todoist.com/help/todoist/get-started/plan-your-week-with-the-upcoming-view-OKOg1mR8) — dzień pracy i terminy.
- [OmniFocus — Review](https://support.omnigroup.com/documentation/omnifocus/universal/4.3.3/en/perspectives/) i [Sunsama — Weekly Review](https://roadmap.sunsama.com/changelog/weekly-review-20) — przegląd projektów i wyników.
- [Linear — Inbox](https://linear.app/docs/inbox) oraz [Triage Intelligence](https://linear.app/docs/triage-intelligence) — przegląd klawiaturą, odraczanie i sugestie.
- [Asana — follow-up](https://help.asana.com/s/article/different-types-of-tasks) i [The Kanban Guide](https://kanbanguides.org/the-kanban-guide/2025.5/pdf/kanban-guide.v2025.5.en.pdf) — powrót do sprawy oraz wiek rozpoczętej pracy.
- [Obsidian Bases](https://obsidian.md/help/bases) — perspektywy na lokalne pliki i ich właściwości.
