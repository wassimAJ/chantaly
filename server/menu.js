import { categories } from '../src/shared.js'

// Only for the initial local database. Edits live in PostgreSQL.
const base = [
  [
    'Kibbeh Bites',
    'كبّة مقلية',
    0,
    9,
    'Crisp bulgur shells filled with spiced beef, onions and pine nuts.',
    'كبّة برغل مقرمشة محشوّة باللحم المتبّل والبصل والصنوبر.',
  ],
  [
    'Cheese Rolls',
    'رقاقات بالجبنة',
    0,
    7,
    'Thin, golden pastry wrapped around a soft blend of white cheeses.',
    'رقاقات ذهبية مقرمشة محشوّة بخليط من الأجبان البيضاء.',
  ],
  [
    'Spinach Fatayer',
    'فطاير سبانخ',
    1,
    6,
    'Hand-folded triangles with spinach, lemon, sumac and onion.',
    'فطاير مثلّثة محشوّة بالسبانخ والحامض والسمّاق والبصل.',
  ],
  [
    'Mini Zaatar Manakish',
    'مناقيش زعتر صغيرة',
    2,
    5,
    'Soft mini flatbreads topped with zaatar, sesame and olive oil.',
    'مناقيش صغيرة وطرية بالزعتر والسمسم وزيت الزيتون.',
  ],
  [
    'Meat Sambousek',
    'سمبوسك باللحمة',
    1,
    8,
    'Half-moons of pastry filled with minced beef and toasted pine nuts.',
    'عجينة على شكل هلال محشوّة باللحمة المفرومة والصنوبر المحمّص.',
  ],
  [
    'Lahme B Ajeen',
    'لحمة بعجين',
    2,
    8,
    'Open flatbreads with minced beef, tomatoes and Lebanese spices.',
    'عجين رقيق مع لحمة مفرومة وبندورة وبهارات لبنانية.',
  ],
  [
    'Mini Margherita Pizza',
    'بيتزا مارغريتا صغيرة',
    2,
    6,
    'Little rounds of dough with tomato, mozzarella and basil.',
    'بيتزا صغيرة بصلصة البندورة وجبنة الموزاريلا والحبق.',
  ],
]
const singles = base.map(([name, ar, cat, price, description, descriptionAr], i) => ({
  id: 'p' + i,
  name,
  ar,
  category: categories[cat],
  unit: '12 pieces',
  unitAr: '١٢ قطعة',
  description,
  descriptionAr,
  price,
  image: 'i' + i,
  hidden: false,
  archived: false,
}))
const extras = [
  ['Hotdog Rolls', 'لفائف الهوت دوغ'],
  ['Meat Rolls', 'رقاقات باللحمة'],
  ['Cheese Sambousek', 'سمبوسك بالجبنة'],
  ['Mini Pizza', 'بيتزا صغيرة'],
  ['Shrimp Rolls', 'رقاقات بالقريدس'],
  ['Chicken Pesto Rolls', 'رقاقات دجاج بالبيستو'],
]
const all = [...singles, ...extras.map(([name, ar]) => ({ name, ar }))]
const boxes = [
  ['Gathering Box', 'علبة اللّمّة', 32, '8–10', [4, 1, 10, 3, 7, 0, 2]],
  ['Family Party Box', 'علبة العيلة', 47, '12–15', [5, 6, 1, 0, 8, 9, 10, 7, 2, 3]],
  ['Celebration Box', 'علبة الاحتفال', 75, '15–20', [5, 9, 10, 7, 2, 11, 3, 4, 6, 1, 0, 12, 8]],
].map(([name, ar, price, guests, mix], i) => ({
  id: 'b' + i,
  name,
  ar,
  price,
  unit: mix.length * 12 + ' pieces',
  unitAr: (mix.length * 12).toLocaleString('ar-EG') + ' قطعة',
  description: mix.length + ' varieties · Serves ' + guests + ' guests',
  descriptionAr: 'أصناف متنوّعة · عدد الضيوف ' + guests,
  category: categories[3],
  image: 'i7',
  hidden: false,
  archived: false,
  contents: mix.map((n) => ({ name: all[n].name, ar: all[n].ar, qty: 12 })),
}))

export const sampleMenu = [...singles, ...boxes]
