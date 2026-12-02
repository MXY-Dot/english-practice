// Grammar Bank: a short reference for the grammar of each lesson.
// Shape: { title, rules: [ru], table?: [[header…], [row…]…], examples: [[en, ru]], tip? }
// Rules are in Russian, examples in English with a translation. **bold** works (rich()).

export const GRAMMAR = {
  '1A': {
    title: 'Verb be (+), subject pronouns',
    rules: [
      'Глагол **be** (быть) в настоящем времени имеет три формы: **am**, **is**, **are**. В русском он часто опускается («Я студент»), а в английском обязателен.',
      'В разговорной речи используют сокращения: I\'m, you\'re, he\'s, she\'s, it\'s, we\'re, they\'re.',
    ],
    table: [['Местоимение', 'Полная форма', 'Сокращение'], ['I', 'I am', "I'm"], ['you', 'you are', "you're"], ['he / she / it', 'he is', "he's"], ['we', 'we are', "we're"], ['they', 'they are', "they're"]],
    examples: [['I am a student.', 'Я студент.'], ["She's from Italy.", 'Она из Италии.'], ["We're in class 2.", 'Мы в классе 2.']],
    tip: '**it** — для предметов и животных, **they** — для всех во множественном числе (и людей, и предметов).',
  },
  '1B': {
    title: 'Verb be (− and ?)',
    rules: [
      'Отрицание: после am / is / are ставим **not**. Сокращения: isn\'t, aren\'t, но I\'m not (не «I amn\'t»).',
      'Вопрос: глагол be ставим **перед** подлежащим. Краткий ответ: Yes, I am. / No, I\'m not.',
    ],
    table: [['', 'Отрицание', 'Вопрос'], ['I', "I'm not", 'Am I…?'], ['he / she / it', "he isn't", 'Is he…?'], ['you / we / they', "they aren't", 'Are they…?']],
    examples: [["He isn't from Spain.", 'Он не из Испании.'], ['Are you Russian?', 'Ты русский?'], ["Yes, I am. / No, I'm not.", 'Да. / Нет.']],
    tip: 'В кратком положительном ответе сокращать нельзя: Yes, I am (не «Yes, I\'m»).',
  },
  '1C': {
    title: 'Possessive adjectives',
    rules: [
      'Притяжательные местоимения стоят **перед существительным** и не меняются по роду и числу.',
      'Не путайте **its** (его — у предмета) и **it\'s** (= it is), **your** (твой) и **you\'re** (= you are).',
    ],
    table: [['Личное', 'Притяжательное', 'Перевод'], ['I', 'my', 'мой'], ['you', 'your', 'твой / ваш'], ['he', 'his', 'его'], ['she', 'her', 'её'], ['it', 'its', 'его / её (предмета)'], ['we', 'our', 'наш'], ['they', 'their', 'их']],
    examples: [["What's your name?", 'Как тебя зовут?'], ['Her surname is Brown.', 'Её фамилия Браун.'], ['This is our classroom.', 'Это наш класс.']],
  },
  '2A': {
    title: 'a / an, plurals, this / that / these / those',
    rules: [
      '**a** — перед согласным звуком (a book), **an** — перед гласным звуком (an umbrella, an hour).',
      'Множественное число: + **s** (keys), после s, ss, sh, ch, x + **es** (watches, boxes), согласная + y → **ies** (diary → diaries).',
      'Исключения: man → men, woman → women, child → children, person → people.',
      '**this / these** — близко (это / эти), **that / those** — далеко (то / те).',
    ],
    table: [['', 'Близко', 'Далеко'], ['Ед. число', 'this', 'that'], ['Мн. число', 'these', 'those']],
    examples: [["What's this? It's a wallet.", 'Что это? Это бумажник.'], ['These are my keys.', 'Это мои ключи.'], ['Those glasses are expensive.', 'Те очки дорогие.']],
  },
  '2B': {
    title: 'Adjectives',
    rules: [
      'Прилагательное стоит **перед существительным** (a red car) или **после be** (The car is red).',
      'Прилагательные не меняются: нет окончаний для множественного числа (big houses, не «bigs»).',
      'Усилители ставим перед прилагательным: **very / really** (очень), **quite** (довольно).',
    ],
    examples: [["It's a very fast car.", 'Это очень быстрая машина.'], ['These shoes are cheap.', 'Эти туфли дешёвые.'], ["It's quite expensive.", 'Это довольно дорого.']],
    tip: 'Нельзя: «a car red», «very much expensive».',
  },
  '2C': {
    title: "Imperatives, let's",
    rules: [
      'Повелительное наклонение = инфинитив без to: **Sit down!** Отрицание: **Don\'t** + глагол: Don\'t worry!',
      '**Let\'s** + глагол — предложение сделать что-то вместе: Let\'s go! Отрицание: **Let\'s not** go.',
    ],
    examples: [['Open the window, please.', 'Открой, пожалуйста, окно.'], ["Don't be late!", 'Не опаздывай!'], ["Let's have a coffee.", 'Давай выпьем кофе.']],
  },
  '3A': {
    title: 'Present simple + and −',
    rules: [
      'Present simple — о привычках, фактах, том, что бывает регулярно.',
      'С **he / she / it** к глаголу добавляется **-s** (works), после s, sh, ch, x, o — **-es** (watches, goes), согласная + y → **-ies** (studies). have → **has**.',
      'Отрицание: **don\'t** + глагол, с he / she / it — **doesn\'t** + глагол (без -s!).',
    ],
    table: [['', '+', '−'], ['I / you / we / they', 'I work', "I don't work"], ['he / she / it', 'she works', "she doesn't work"]],
    examples: [['I live in a flat.', 'Я живу в квартире.'], ['He watches TV every evening.', 'Он смотрит телевизор каждый вечер.'], ["She doesn't drink coffee.", 'Она не пьёт кофе.']],
    tip: 'Ошибка: «She doesn\'t works». После doesn\'t окончание -s не нужно.',
  },
  '3B': {
    title: 'Present simple ?',
    rules: [
      'Вопрос: **Do** + подлежащее + глагол. С he / she / it — **Does** + подлежащее + глагол (без -s).',
      'Краткие ответы: Yes, I do. / No, I don\'t. Yes, she does. / No, she doesn\'t.',
      'С вопросительным словом: What **do** you do? Where **does** he work?',
    ],
    table: [['Вопрос', 'Краткий ответ'], ['Do you work at night?', "Yes, I do. / No, I don't."], ['Does she wear a uniform?', "Yes, she does. / No, she doesn't."]],
    examples: [['What do you do? I\'m a nurse.', 'Кем ты работаешь? Я медсестра.'], ['Does he earn a lot of money?', 'Он много зарабатывает?'], ['Where do they live?', 'Где они живут?']],
  },
  '3C': {
    title: 'Word order in questions',
    rules: [
      'Порядок слов в вопросе: **(вопросительное слово) + вспомогательный глагол + подлежащее + основной глагол**. Формула: **QASI** — Question word, Auxiliary, Subject, Infinitive.',
      'С глаголом be: вопросительное слово + **be** + подлежащее: Where **are** you from?',
    ],
    table: [['Question word', 'Auxiliary', 'Subject', 'Verb'], ['Where', 'do', 'you', 'live?'], ['What time', 'does', 'she', 'get up?'], ['', 'Do', 'they', 'have a dog?']],
    examples: [['What kind of music do you like?', 'Какую музыку ты любишь?'], ['How many pets do you have?', 'Сколько у тебя питомцев?'], ['Where is your sister?', 'Где твоя сестра?']],
  },
  '4A': {
    title: "Possessive 's, Whose…?",
    rules: [
      'Принадлежность у людей: имя + **\'s**: Anna\'s car (машина Анны).',
      'Если существительное во множественном числе на -s, ставим только апостроф: my **parents\'** house.',
      '**Whose** — чей? Whose bag is this? It\'s Tom\'s.',
    ],
    examples: [["This is my brother's room.", 'Это комната моего брата.'], ["Whose phone is this? It's Maria's.", 'Чей это телефон? Марии.'], ["My parents' names are Ann and Bill.", 'Моих родителей зовут Энн и Билл.']],
    tip: "'s может означать три вещи: принадлежность (Tom's), is (he's) или has (he's got).",
  },
  '4B': {
    title: 'Prepositions of time and place',
    rules: [
      '**at** + время и некоторые выражения: at 7 o\'clock, at night, at the weekend.',
      '**in** + части дня, месяцы, годы, времена года: in the morning, in June, in 2025, in summer.',
      '**on** + дни и даты: on Monday, on 3rd May, on Sunday morning.',
      'Место: **at** home / work / school, **in** a city / country / room, **to** — движение: go **to** work (но go home без to).',
    ],
    table: [['at', 'in', 'on'], ['at 6.30', 'in the morning', 'on Monday'], ['at night', 'in April', 'on Friday evening'], ['at the weekend', 'in winter', 'on 1st May']],
    examples: [['I get up at seven.', 'Я встаю в семь.'], ['We go to work in the morning.', 'Мы едем на работу утром.'], ['She is at home on Sundays.', 'По воскресеньям она дома.']],
  },
  '4C': {
    title: 'Position of adverbs, expressions of frequency',
    rules: [
      'Наречия частотности (always, usually, often, sometimes, hardly ever, never) ставим **перед основным глаголом**, но **после be**.',
      'Выражения частотности (every day, once a week, twice a month) обычно стоят **в конце** предложения.',
    ],
    examples: [['I usually get up at 7.', 'Я обычно встаю в 7.'], ["He's never late.", 'Он никогда не опаздывает.'], ['We go swimming twice a week.', 'Мы ходим плавать два раза в неделю.']],
    tip: '**never** уже отрицание: «I never drink coffee», а не «I don\'t never drink».',
  },
  '5A': {
    title: "can / can't",
    rules: [
      '**can** + глагол: уметь, мочь, разрешено. Форма одинаковая для всех лиц: I can, she can (без -s).',
      'Отрицание: **can\'t** (cannot). Вопрос: **Can** you…? Ответ: Yes, I can. / No, I can\'t.',
      'После can глагол без to: I can swim (не «can to swim»).',
    ],
    examples: [['She can play the guitar.', 'Она умеет играть на гитаре.'], ["I can't come tonight.", 'Я не могу прийти сегодня вечером.'], ['Can you help me?', 'Ты можешь мне помочь?']],
  },
  '5B': {
    title: 'Present continuous',
    rules: [
      'Present continuous — действие происходит **сейчас, в момент речи**: **am / is / are + глагол-ing**.',
      'Правописание -ing: make → making (e убираем), run → running, swim → swimming (удваиваем согласную после краткой гласной).',
      'Отрицание: I\'m not / he isn\'t / they aren\'t + -ing. Вопрос: **Are** you working?',
    ],
    table: [['', '+', '−', '?'], ['I', "I'm reading", "I'm not reading", 'Am I reading?'], ['he / she / it', "she's sleeping", "she isn't sleeping", 'Is she sleeping?'], ['you / we / they', "they're talking", "they aren't talking", 'Are they talking?']],
    examples: [['The baby is crying.', 'Ребёнок плачет.'], ["They're having a party.", 'У них вечеринка.'], ['What are you doing?', 'Что ты делаешь?']],
  },
  '5C': {
    title: 'Present simple or present continuous?',
    rules: [
      '**Present simple** — обычно, всегда, регулярно: I **wear** jeans every day.',
      '**Present continuous** — сейчас, сегодня, в данный момент: Today I\'**m wearing** a suit.',
      'Слова-подсказки: always, usually, every day → simple; now, at the moment, today, look! → continuous.',
      'Глаголы like, love, want, know, need обычно не используются в continuous: I **want** a coffee now.',
    ],
    examples: [['It usually rains in autumn.', 'Осенью обычно идёт дождь.'], ["Look! It's snowing.", 'Смотри! Идёт снег.'], ["What do you do? I'm a teacher. What are you doing? I'm reading.", 'Кем ты работаешь? Я учитель. Что ты делаешь? Читаю.']],
  },
  '6A': {
    title: 'Object pronouns',
    rules: [
      'Объектные местоимения стоят **после глагола** или **после предлога**: I love **her**. Listen to **me**.',
    ],
    table: [['Подлежащее', 'Объект', 'Перевод'], ['I', 'me', 'меня, мне'], ['you', 'you', 'тебя, тебе'], ['he', 'him', 'его, ему'], ['she', 'her', 'её, ей'], ['it', 'it', 'его / её (предмет)'], ['we', 'us', 'нас, нам'], ['they', 'them', 'их, им']],
    examples: [['Can you help me?', 'Можешь мне помочь?'], ['I see him every day.', 'Я вижу его каждый день.'], ['Give it to them.', 'Отдай это им.']],
  },
  '6B': {
    title: 'like + (verb + -ing)',
    rules: [
      'После **like, love, hate, enjoy, don\'t mind** глагол ставится в форме **-ing**.',
      'Шкала: love ❤️ > like 👍 > don\'t mind 😐 > don\'t like 👎 > hate 😡.',
    ],
    examples: [['I love dancing.', 'Я обожаю танцевать.'], ["She doesn't like getting up early.", 'Она не любит рано вставать.'], ["I don't mind cooking.", 'Я не против готовить.']],
    tip: 'Даты: пишем 3rd May, говорим «the third of May» или «May the third».',
  },
  '6C': {
    title: 'Revision: be or do?',
    rules: [
      '**be** (am / is / are) — с прилагательными, существительными, местами, -ing: Are you tired? She isn\'t at home.',
      '**do / does** — вспомогательный глагол для present simple других глаголов: Do you like jazz? He doesn\'t play the piano.',
      'Вопрос «Ты…?» с прилагательным → Are you…? Вопрос «Ты (делаешь)…?» с глаголом → Do you…?',
    ],
    examples: [['Are you a musician?', 'Ты музыкант?'], ['Do you play an instrument?', 'Ты играешь на инструменте?'], ["He isn't happy. He doesn't like his job.", 'Он несчастлив. Ему не нравится его работа.']],
  },
  '7A': {
    title: 'Past simple of be: was / were',
    rules: [
      'Прошедшее время глагола be: **was** (I, he, she, it) и **were** (you, we, they).',
      'Отрицание: wasn\'t, weren\'t. Вопрос: **Was** he…? **Were** you…?',
      '«Я родился» = I **was born** (не «I born»).',
    ],
    table: [['', '+', '−', '?'], ['I / he / she / it', 'was', "wasn't", 'Was…?'], ['you / we / they', 'were', "weren't", 'Were…?']],
    examples: [['I was at home yesterday.', 'Вчера я был дома.'], ["They weren't at school.", 'Их не было в школе.'], ['Where were you born?', 'Где ты родился?']],
  },
  '7B': {
    title: 'Past simple: regular verbs',
    rules: [
      'Правильные глаголы: + **-ed** (worked), если оканчивается на -e — + **d** (arrived), согласная + y → **ied** (studied), stop → stopped.',
      'Отрицание: **didn\'t** + глагол (без -ed). Вопрос: **Did** you + глагол?',
      'Форма одинаковая для всех лиц.',
    ],
    examples: [['We booked a hotel.', 'Мы забронировали отель.'], ["She didn't miss the flight.", 'Она не опоздала на рейс.'], ['Did you wait a long time?', 'Ты долго ждал?']],
    tip: 'Ошибка: «I didn\'t wanted». После didn\'t — глагол без -ed.',
  },
  '7C': {
    title: 'Past simple: irregular verbs',
    rules: [
      'У неправильных глаголов особая форма прошедшего времени, её нужно запомнить: go → **went**, have → **had**, get → **got**, see → **saw**, buy → **bought**.',
      'В отрицании и вопросе — как у правильных: **didn\'t go**, **Did** you **have**…?',
    ],
    table: [['Глагол', 'Past simple'], ['go', 'went'], ['have', 'had'], ['get', 'got'], ['leave', 'left'], ['meet', 'met'], ['come', 'came']],
    examples: [['We went to a party.', 'Мы ходили на вечеринку.'], ['Did you have a good time?', 'Ты хорошо провёл время?'], ["I didn't get home until 3.", 'Я добрался домой только в 3.']],
  },
  '8A': {
    title: 'Past simple: regular and irregular',
    rules: [
      'В рассказах о прошлом используем past simple: правильные глаголы на -ed, неправильные — особая форма.',
      'Вопрос всегда с **did** + инфинитив, кроме глагола be (was / were) и вопросов к подлежащему: **Who saw** him?',
    ],
    examples: [['The detective found a knife.', 'Детектив нашёл нож.'], ['What did you hear?', 'Что ты слышал?'], ['Who killed him?', 'Кто его убил?']],
  },
  '8B': {
    title: 'there is / there are, some / any',
    rules: [
      '**There is** + единственное число, **there are** + множественное — «есть, находится» (о том, что где-то есть).',
      '**some** — в утвердительных предложениях, **any** — в отрицаниях и вопросах.',
    ],
    table: [['', 'Ед. число', 'Мн. число'], ['+', "There's a sofa.", 'There are some chairs.'], ['−', "There isn't a garage.", "There aren't any pictures."], ['?', 'Is there a garden?', 'Are there any shelves?']],
    examples: [['There are two bedrooms upstairs.', 'Наверху две спальни.'], ["There isn't a garden.", 'Сада нет.'], ['Are there any lamps in the room?', 'В комнате есть лампы?']],
  },
  '8C': {
    title: 'there was / there were; prepositions of place and movement',
    rules: [
      'Прошедшее время: **there was** + ед. число, **there were** + мн. число. Отрицание: there wasn\'t / weren\'t. Вопрос: Was there…? Were there…?',
      'Предлоги места: in front of, behind, opposite, next to, between, above, below.',
      'Предлоги движения: up, down, across, into, out of, along, over.',
    ],
    examples: [['There was a strange noise.', 'Был странный шум.'], ["There weren't any guests.", 'Гостей не было.'], ['She ran out of the room and down the stairs.', 'Она выбежала из комнаты и сбежала вниз по лестнице.']],
  },
  '9A': {
    title: 'Countable / uncountable nouns, a / an, some / any',
    rules: [
      'Исчисляемые (можно посчитать): an apple, two apples. Неисчисляемые (нельзя): water, bread, rice, money — у них нет множественного числа и нет a / an.',
      '**a / an** — с исчисляемыми в ед. числе. **some** (+) и **any** (− ?) — с неисчисляемыми и с мн. числом.',
    ],
    table: [['', 'Исчисляемые', 'Неисчисляемые'], ['+', 'an egg / some eggs', 'some cheese'], ['−', "I don't have any eggs.", "There isn't any milk."], ['?', 'Are there any tomatoes?', 'Is there any juice?']],
    examples: [['I had some pasta for dinner.', 'На ужин у меня были макароны.'], ["We don't have any bread.", 'У нас нет хлеба.'], ['Would you like an apple?', 'Хочешь яблоко?']],
  },
  '9B': {
    title: 'Quantifiers: how much / how many, a lot of',
    rules: [
      '**How many** + исчисляемые (How many eggs?), **how much** + неисчисляемые (How much sugar?).',
      '**a lot of** — много (и с теми, и с другими), чаще в утвердительных. **much / many** — обычно в отрицаниях и вопросах.',
      '**a little** + неисчисляемые, **a few** + исчисляемые = немного. **not … any / none** = нисколько.',
    ],
    examples: [['How much salt do you eat?', 'Сколько соли ты ешь?'], ["I don't drink much coffee.", 'Я пью мало кофе.'], ['She eats a lot of vegetables.', 'Она ест много овощей.']],
  },
  '9C': {
    title: 'Comparative adjectives',
    rules: [
      'Короткие прилагательные: + **-er** (cheap → cheaper), big → bigger, easy → easier.',
      'Длинные: **more** + прилагательное (expensive → more expensive).',
      'Исключения: good → **better**, bad → **worse**, far → **further**. После сравнительной степени — **than**.',
    ],
    table: [['Прилагательное', 'Сравнительная степень'], ['old', 'older'], ['hot', 'hotter'], ['happy', 'happier'], ['beautiful', 'more beautiful'], ['good / bad', 'better / worse']],
    examples: [['Russia is bigger than China.', 'Россия больше Китая.'], ['This menu is more expensive.', 'Это меню дороже.'], ['My English is better than last year.', 'Мой английский лучше, чем в прошлом году.']],
  },
  '10A': {
    title: 'Superlative adjectives',
    rules: [
      'Короткие: **the** + прилагательное + **-est** (the cheapest, the biggest, the happiest).',
      'Длинные: **the most** + прилагательное (the most dangerous).',
      'Исключения: good → **the best**, bad → **the worst**, far → **the furthest**. Часто после: **in** + место (the tallest building in the world).',
    ],
    examples: [["It's the oldest building in the city.", 'Это самое старое здание в городе.'], ['This is the most dangerous road in the world.', 'Это самая опасная дорога в мире.'], ["It's the best museum I know.", 'Это лучший музей, который я знаю.']],
  },
  '10B': {
    title: 'be going to (plans)',
    rules: [
      '**be going to** + глагол — планы и намерения на будущее: I\'m going to visit Rome.',
      'Отрицание: I\'m not / he isn\'t going to… Вопрос: **Are** you **going to**…?',
      'Выражения будущего времени: tonight, tomorrow, next week, next year, this weekend, the day after tomorrow.',
    ],
    examples: [["We're going to stay in a hotel.", 'Мы собираемся остановиться в отеле.'], ["She isn't going to hire a car.", 'Она не будет брать машину напрокат.'], ['What are you going to do next summer?', 'Что ты будешь делать следующим летом?']],
    tip: 'С go обычно говорят просто I\'m going to the beach (а не «going to go to»).',
  },
  '10C': {
    title: 'be going to (predictions)',
    rules: [
      '**be going to** также используется для **предсказаний**, когда мы видим признаки того, что что-то произойдёт: Look at the clouds! It\'s going to rain.',
    ],
    examples: [["You're going to meet someone special.", 'Ты встретишь кого-то особенного.'], ["Be careful! You're going to fall!", 'Осторожно! Ты сейчас упадёшь!'], ["They're going to win.", 'Они выиграют.']],
  },
  '11A': {
    title: 'Adverbs (manner and modifiers)',
    rules: [
      'Наречие образа действия отвечает на вопрос «как?»: прилагательное + **-ly** (slow → slowly, careful → carefully), согласная + y → **-ily** (easy → easily).',
      'Исключения: good → **well**, fast → **fast**, hard → **hard**, early → **early**, late → **late**.',
      'Прилагательное описывает **существительное** (a slow driver), наречие — **глагол** (he drives slowly).',
    ],
    examples: [['She speaks English very well.', 'Она очень хорошо говорит по-английски.'], ['Please drive carefully.', 'Пожалуйста, веди машину осторожно.'], ['He works hard.', 'Он усердно работает.']],
    tip: '**hardly** — это не «усердно», а «едва, почти не».',
  },
  '11B': {
    title: 'verb + to + infinitive',
    rules: [
      'После некоторых глаголов следующий глагол ставится с **to**: want, need, would like, hope, decide, plan, promise, forget, remember, learn, try, start.',
      'Отрицание: **not to**: I decided **not to** buy it.',
    ],
    examples: [['I want to travel more.', 'Я хочу больше путешествовать.'], ["Don't forget to call me.", 'Не забудь мне позвонить.'], ['We decided to save money.', 'Мы решили копить деньги.']],
    tip: 'Сравните: I **like** cook**ing** (6B), но I **want to** cook.',
  },
  '11C': {
    title: 'Definite article: the or no the',
    rules: [
      '**the** — когда понятно, о чём речь, или предмет единственный: the internet, the sun, the station near my house.',
      '**Без артикля** — когда говорим в общем: I love music. Phones are expensive. А также: go home / to work / to bed, at school, by bus, have breakfast.',
    ],
    examples: [['I bought a phone. The phone is great.', 'Я купил телефон. Телефон отличный.'], ['I never use the internet at night.', 'Я никогда не пользуюсь интернетом ночью.'], ['Children love games.', 'Дети любят игры.']],
  },
  '12A': {
    title: 'Present perfect',
    rules: [
      'Present perfect = **have / has + третья форма глагола** (past participle). Говорит об опыте в жизни, без указания когда: Have you ever been to London?',
      '**ever** — когда-либо (в вопросах), **never** — никогда.',
      'Правильные глаголы: third form = -ed (worked). Неправильные нужно учить: see → seen, eat → eaten.',
    ],
    table: [['', '+', '−', '?'], ['I / you / we / they', "I've seen", "I haven't seen", 'Have you seen…?'], ['he / she / it', "she's been", "she hasn't been", 'Has she been…?']],
    examples: [["I've seen this film ten times!", 'Я смотрел этот фильм десять раз!'], ['Have you ever eaten sushi?', 'Ты когда-нибудь ел суши?'], ["She's never been to Paris.", 'Она никогда не была в Париже.']],
    tip: '**been** vs **gone**: He\'s **been** to Rome (был и вернулся), He\'s **gone** to Rome (уехал и сейчас там).',
  },
  '12B': {
    title: 'Present perfect or past simple?',
    rules: [
      '**Present perfect** — опыт, когда именно — неважно: I\'ve been to Spain.',
      '**Past simple** — когда указано время или ясно, когда это было: I went there **last year**.',
      'Обычный разговор: вопрос в present perfect, подробности — в past simple. Have you ever…? — Yes, I have. — When did you…?',
    ],
    examples: [['Have you ever lost your phone? Yes, I have. I lost it last week.', 'Ты когда-нибудь терял телефон? Да. Я потерял его на прошлой неделе.'], ["I've flown in a helicopter. I flew over New York in 2019.", 'Я летал на вертолёте. Я пролетал над Нью-Йорком в 2019.'], ['When did you buy it?', 'Когда ты это купил?']],
    tip: 'С yesterday, last…, ago, in 2010 present perfect не используется.',
  },
  '12C': {
    title: 'Revision: question formation',
    rules: [
      'Present simple: (Wh-) + **do / does** + подлежащее + глагол: Where do you live?',
      'Present continuous / be: (Wh-) + **am / is / are** + подлежащее (+ -ing): What are you doing?',
      'Past simple: (Wh-) + **did** + подлежащее + глагол: When did you start?',
      'Future (going to): (Wh-) + **are** + подлежащее + **going to** + глагол. Present perfect: **Have** you **ever** + 3-я форма?',
    ],
    examples: [['Where did you grow up?', 'Где ты вырос?'], ['What are you going to do next year?', 'Что ты собираешься делать в следующем году?'], ['Have you ever met a famous person?', 'Ты когда-нибудь встречал знаменитость?']],
  },
};
