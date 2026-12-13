// ==========================================
// 1. EXPANDED FOOD DATABASE (Per 100g + Smart Default Units)
// ==========================================
const FOOD_DB = [
  // --- Breakfast & Grains ---
  { name: "Oats (Dry)", cal100: 389, protein100: 16.9, unitName: "Bowls", servingGrams: 50, defaultUnit: "grams" },
  { name: "Muesli (Unsweetened)", cal100: 370, protein100: 10.0, unitName: "Bowls", servingGrams: 50, defaultUnit: "grams" },
  { name: "Cornflakes", cal100: 357, protein100: 7.5, unitName: "Bowls", servingGrams: 40, defaultUnit: "grams" },
  { name: "Whole Wheat Roti / Chapati", cal100: 297, protein100: 9.8, unitName: "Pieces", servingGrams: 35, defaultUnit: "unit" },
  { name: "Plain Paratha (With Oil/Ghee)", cal100: 325, protein100: 7.5, unitName: "Pieces", servingGrams: 65, defaultUnit: "unit" },
  { name: "Aloo Paratha", cal100: 260, protein100: 6.0, unitName: "Pieces", servingGrams: 110, defaultUnit: "unit" },
  { name: "Paneer Paratha", cal100: 290, protein100: 10.5, unitName: "Pieces", servingGrams: 120, defaultUnit: "unit" },
  { name: "Puri (Whole Wheat)", cal100: 370, protein100: 7.5, unitName: "Pieces", servingGrams: 30, defaultUnit: "unit" },
  { name: "Naan (Butter)", cal100: 310, protein100: 8.5, unitName: "Pieces", servingGrams: 90, defaultUnit: "unit" },
  { name: "White Rice (Cooked)", cal100: 130, protein100: 2.7, unitName: "Bowls", servingGrams: 150, defaultUnit: "grams" },
  { name: "Brown Rice (Cooked)", cal100: 112, protein100: 2.6, unitName: "Bowls", servingGrams: 150, defaultUnit: "grams" },
  { name: "Jeera Rice", cal100: 155, protein100: 2.8, unitName: "Bowls", servingGrams: 160, defaultUnit: "grams" },
  { name: "Poha (Cooked)", cal100: 130, protein100: 2.6, unitName: "Plates", servingGrams: 180, defaultUnit: "unit" },
  { name: "Upma (Cooked)", cal100: 135, protein100: 3.5, unitName: "Bowls", servingGrams: 180, defaultUnit: "unit" },
  { name: "Dalia / Broken Wheat (Cooked)", cal100: 115, protein100: 3.8, unitName: "Bowls", servingGrams: 200, defaultUnit: "unit" },
  { name: "Idli", cal100: 146, protein100: 4.5, unitName: "Pieces", servingGrams: 40, defaultUnit: "unit" },
  { name: "Plain Dosa", cal100: 168, protein100: 3.9, unitName: "Pieces", servingGrams: 100, defaultUnit: "unit" },
  { name: "Masala Dosa", cal100: 195, protein100: 4.2, unitName: "Pieces", servingGrams: 180, defaultUnit: "unit" },
  { name: "Uttapam", cal100: 175, protein100: 4.5, unitName: "Pieces", servingGrams: 120, defaultUnit: "unit" },
  { name: "Medu Vada", cal100: 290, protein100: 8.5, unitName: "Pieces", servingGrams: 50, defaultUnit: "unit" },
  { name: "Brown / Whole Wheat Bread", cal100: 247, protein100: 10.5, unitName: "Slices", servingGrams: 28, defaultUnit: "unit" },
  { name: "White Bread", cal100: 265, protein100: 8.0, unitName: "Slices", servingGrams: 25, defaultUnit: "unit" },
  { name: "Besan Chilla", cal100: 185, protein100: 9.5, unitName: "Pieces", servingGrams: 80, defaultUnit: "unit" },
  { name: "Moong Dal Chilla", cal100: 165, protein100: 10.5, unitName: "Pieces", servingGrams: 80, defaultUnit: "unit" },
  { name: "Khichdi (Moong Dal)", cal100: 120, protein100: 4.5, unitName: "Bowls", servingGrams: 200, defaultUnit: "unit" },
  { name: "Boiled Potato", cal100: 87, protein100: 1.9, unitName: "Pieces", servingGrams: 150, defaultUnit: "unit" },
  { name: "Sweet Potato (Boiled)", cal100: 86, protein100: 1.6, unitName: "Pieces", servingGrams: 130, defaultUnit: "grams" },

  // --- Protein Sources (Veg & Non-Veg) ---
  { name: "Boiled Egg (Whole)", cal100: 155, protein100: 12.6, unitName: "Pieces", servingGrams: 50, defaultUnit: "unit" },
  { name: "Egg White (Boiled)", cal100: 52, protein100: 10.9, unitName: "Pieces", servingGrams: 33, defaultUnit: "unit" },
  { name: "Egg Omelette", cal100: 154, protein100: 10.6, unitName: "Eggs", servingGrams: 60, defaultUnit: "unit" },
  { name: "Egg Bhurji", cal100: 165, protein100: 11.0, unitName: "Bowls", servingGrams: 150, defaultUnit: "unit" },
  { name: "Paneer (Raw / Malai)", cal100: 265, protein100: 18.3, unitName: "Portions", servingGrams: 100, defaultUnit: "grams" },
  { name: "Low-Fat Paneer", cal100: 190, protein100: 21.0, unitName: "Portions", servingGrams: 100, defaultUnit: "grams" },
  { name: "Paneer Bhurji", cal100: 215, protein100: 12.5, unitName: "Bowls", servingGrams: 150, defaultUnit: "unit" },
  { name: "Paneer Butter Masala", cal100: 210, protein100: 8.5, unitName: "Bowls", servingGrams: 180, defaultUnit: "unit" },
  { name: "Tofu (Firm)", cal100: 76, protein100: 8.1, unitName: "Portions", servingGrams: 100, defaultUnit: "grams" },
  { name: "Chicken Breast (Grilled/Boiled)", cal100: 165, protein100: 31.0, unitName: "Portions", servingGrams: 100, defaultUnit: "grams" },
  { name: "Chicken Curry", cal100: 145, protein100: 13.5, unitName: "Bowls", servingGrams: 200, defaultUnit: "unit" },
  { name: "Tandoori Chicken", cal100: 195, protein100: 25.0, unitName: "Pieces", servingGrams: 120, defaultUnit: "unit" },
  { name: "Chicken Biryani", cal100: 175, protein100: 9.5, unitName: "Plates", servingGrams: 300, defaultUnit: "grams" },
  { name: "Fish Curry (Rohu / Katla)", cal100: 150, protein100: 16.0, unitName: "Pieces", servingGrams: 120, defaultUnit: "unit" },
  { name: "Grilled Fish / Salmon", cal100: 180, protein100: 22.0, unitName: "Pieces", servingGrams: 100, defaultUnit: "grams" },
  { name: "Prawns (Cooked)", cal100: 115, protein100: 22.0, unitName: "Portions", servingGrams: 100, defaultUnit: "grams" },
  { name: "Mutton Curry", cal100: 220, protein100: 16.5, unitName: "Bowls", servingGrams: 200, defaultUnit: "unit" },
  { name: "Soya Chunks (Dry)", cal100: 345, protein100: 52.0, unitName: "Cups", servingGrams: 50, defaultUnit: "grams" },
  { name: "Whey Protein Powder", cal100: 380, protein100: 75.0, unitName: "Scoops", servingGrams: 32, defaultUnit: "unit" },
  { name: "Sattu Powder (Roasted Chana)", cal100: 390, protein100: 21.0, unitName: "Tbsp", servingGrams: 15, defaultUnit: "grams" },

  // --- Dals, Curries & Sabzi ---
  { name: "Yellow Dal / Dal Tadka", cal100: 110, protein100: 6.0, unitName: "Bowls", servingGrams: 150, defaultUnit: "unit" },
  { name: "Dal Makhani", cal100: 165, protein100: 6.5, unitName: "Bowls", servingGrams: 180, defaultUnit: "unit" },
  { name: "Sambar", cal100: 75, protein100: 3.5, unitName: "Bowls", servingGrams: 150, defaultUnit: "unit" },
  { name: "Rajma Masala", cal100: 127, protein100: 6.8, unitName: "Bowls", servingGrams: 180, defaultUnit: "unit" },
  { name: "Chole / Chickpea Curry", cal100: 145, protein100: 7.2, unitName: "Bowls", servingGrams: 180, defaultUnit: "unit" },
  { name: "Boiled Kala Chana / Sprouts", cal100: 164, protein100: 8.9, unitName: "Bowls", servingGrams: 100, defaultUnit: "grams" },
  { name: "Mixed Veg Sabzi", cal100: 95, protein100: 2.5, unitName: "Bowls", servingGrams: 150, defaultUnit: "unit" },
  { name: "Aloo Gobi / Aloo Bhujia", cal100: 125, protein100: 2.5, unitName: "Bowls", servingGrams: 150, defaultUnit: "unit" },
  { name: "Bhindi Masala", cal100: 110, protein100: 2.2, unitName: "Bowls", servingGrams: 140, defaultUnit: "unit" },
  { name: "Palak Paneer", cal100: 155, protein100: 9.0, unitName: "Bowls", servingGrams: 180, defaultUnit: "unit" },

  // --- Dairy ---
  { name: "Milk (Toned)", cal100: 60, protein100: 3.0, unitName: "Glasses", servingGrams: 250, defaultUnit: "unit" },
  { name: "Milk (Full Cream)", cal100: 85, protein100: 3.3, unitName: "Glasses", servingGrams: 250, defaultUnit: "unit" },
  { name: "Milk (Skimmed)", cal100: 35, protein100: 3.4, unitName: "Glasses", servingGrams: 250, defaultUnit: "unit" },
  { name: "Curd / Dahi", cal100: 63, protein100: 3.5, unitName: "Bowls", servingGrams: 150, defaultUnit: "unit" },
  { name: "Greek Yogurt", cal100: 97, protein100: 9.0, unitName: "Cups", servingGrams: 100, defaultUnit: "grams" },
  { name: "Buttermilk / Chaas", cal100: 25, protein100: 1.5, unitName: "Glasses", servingGrams: 250, defaultUnit: "unit" },
  { name: "Cheese Slice / Cheddar", cal100: 350, protein100: 22.0, unitName: "Slices", servingGrams: 20, defaultUnit: "unit" },

  // --- Fruits & Veggies ---
  { name: "Banana", cal100: 89, protein100: 1.1, unitName: "Pieces", servingGrams: 118, defaultUnit: "unit" },
  { name: "Apple", cal100: 52, protein100: 0.3, unitName: "Pieces", servingGrams: 180, defaultUnit: "unit" },
  { name: "Orange", cal100: 47, protein100: 0.9, unitName: "Pieces", servingGrams: 140, defaultUnit: "unit" },
  { name: "Mango", cal100: 60, protein100: 0.8, unitName: "Pieces", servingGrams: 200, defaultUnit: "unit" },
  { name: "Papaya", cal100: 43, protein100: 0.5, unitName: "Bowls", servingGrams: 150, defaultUnit: "grams" },
  { name: "Watermelon", cal100: 30, protein100: 0.6, unitName: "Bowls", servingGrams: 200, defaultUnit: "grams" },
  { name: "Guava (Amrood)", cal100: 68, protein100: 2.6, unitName: "Pieces", servingGrams: 100, defaultUnit: "unit" },
  { name: "Pomegranate (Anar)", cal100: 83, protein100: 1.7, unitName: "Bowls", servingGrams: 100, defaultUnit: "grams" },
  { name: "Grapes", cal100: 69, protein100: 0.7, unitName: "Bowls", servingGrams: 100, defaultUnit: "grams" },
  { name: "Cucumber / Green Salad", cal100: 16, protein100: 0.7, unitName: "Bowls", servingGrams: 100, defaultUnit: "grams" },

  // --- Sweeteners, Fats, Nuts & Seeds ---
  { name: "Honey", cal100: 304, protein100: 0.3, unitName: "Tbsp", servingGrams: 21, defaultUnit: "unit" },
  { name: "Sugar (White)", cal100: 387, protein100: 0.0, unitName: "Tsp", servingGrams: 5, defaultUnit: "unit" },
  { name: "Jaggery (Gud)", cal100: 383, protein100: 0.4, unitName: "Pieces", servingGrams: 15, defaultUnit: "grams" },
  { name: "Ghee (Desi)", cal100: 900, protein100: 0.0, unitName: "Tsp", servingGrams: 5, defaultUnit: "unit" },
  { name: "Butter", cal100: 717, protein100: 0.9, unitName: "Tbsp", servingGrams: 14, defaultUnit: "unit" },
  { name: "Cooking Oil / Olive Oil", cal100: 884, protein100: 0.0, unitName: "Tsp", servingGrams: 5, defaultUnit: "unit" },
  { name: "Peanut Butter", cal100: 588, protein100: 25.0, unitName: "Tbsp", servingGrams: 16, defaultUnit: "unit" },
  { name: "Almonds (Badam)", cal100: 579, protein100: 21.2, unitName: "Pieces", servingGrams: 1.2, defaultUnit: "unit" },
  { name: "Cashews (Kaju)", cal100: 553, protein100: 18.2, unitName: "Pieces", servingGrams: 1.5, defaultUnit: "unit" },
  { name: "Peanuts (Roasted)", cal100: 585, protein100: 24.0, unitName: "Handfuls", servingGrams: 30, defaultUnit: "grams" },
  { name: "Walnuts (Akhrot)", cal100: 654, protein100: 15.2, unitName: "Halves", servingGrams: 3, defaultUnit: "unit" },
  { name: "Chia Seeds", cal100: 486, protein100: 16.5, unitName: "Tbsp", servingGrams: 12, defaultUnit: "unit" },
  { name: "Flax Seeds", cal100: 534, protein100: 18.3, unitName: "Tbsp", servingGrams: 10, defaultUnit: "unit" },
  { name: "Dates (Khajoor)", cal100: 282, protein100: 2.5, unitName: "Pieces", servingGrams: 8, defaultUnit: "unit" },
  { name: "Raisins (Kishmish)", cal100: 299, protein100: 3.1, unitName: "Tbsp", servingGrams: 15, defaultUnit: "grams" },

  // --- Drinks, Snacks & Fast Food ---
  { name: "Chai (Milk + Sugar)", cal100: 60, protein100: 1.5, unitName: "Cups", servingGrams: 150, defaultUnit: "unit" },
  { name: "Black Coffee / Green Tea", cal100: 2, protein100: 0.1, unitName: "Cups", servingGrams: 200, defaultUnit: "unit" },
  { name: "Cold Coffee (With Sugar)", cal100: 85, protein100: 2.5, unitName: "Glasses", servingGrams: 250, defaultUnit: "unit" },
  { name: "Coconut Water", cal100: 19, protein100: 0.7, unitName: "Glasses", servingGrams: 250, defaultUnit: "unit" },
  { name: "Makhana (Roasted Fox Nuts)", cal100: 347, protein100: 9.7, unitName: "Bowls", servingGrams: 30, defaultUnit: "grams" },
  { name: "Roasted Chana (Bhuna Chana)", cal100: 369, protein100: 19.0, unitName: "Handfuls", servingGrams: 30, defaultUnit: "grams" },
  { name: "Dark Chocolate (70%)", cal100: 598, protein100: 7.8, unitName: "Squares", servingGrams: 10, defaultUnit: "unit" },
  { name: "Samosa", cal100: 262, protein100: 4.5, unitName: "Pieces", servingGrams: 100, defaultUnit: "unit" },
  { name: "Maggi / Instant Noodles (1 Pack)", cal100: 427, protein100: 8.5, unitName: "Packs", servingGrams: 70, defaultUnit: "unit" },
  { name: "Pizza (Regular Cheese/Veg)", cal100: 266, protein100: 11.0, unitName: "Slices", servingGrams: 100, defaultUnit: "unit" },
  { name: "Burger (Veg / Chicken)", cal100: 250, protein100: 11.5, unitName: "Pieces", servingGrams: 150, defaultUnit: "unit" },
  { name: "French Fries", cal100: 312, protein100: 3.4, unitName: "Portions", servingGrams: 100, defaultUnit: "grams" },
  { name: "Momos (Steamed Veg/Chicken)", cal100: 175, protein100: 8.0, unitName: "Pieces", servingGrams: 35, defaultUnit: "unit" },
  { name: "Egg Roll / Chicken Roll", cal100: 225, protein100: 9.5, unitName: "Pieces", servingGrams: 180, defaultUnit: "unit" },
  { name: "Biscuits (Marie / Digestive)", cal100: 450, protein100: 7.0, unitName: "Pieces", servingGrams: 10, defaultUnit: "unit" },
  { name: "Soft Drink / Cola", cal100: 42, protein100: 0.0, unitName: "Glasses", servingGrams: 250, defaultUnit: "unit" }
];

// ==========================================
// 2. EXPANDED EXERCISE DATABASE (MET + Muscle Impact)
// ==========================================
const EXERCISE_DB = [
  // --- Chest ---
  { name: "Flat Bench Press (Barbell / Dumbbell)", category: "Chest", met: 6.0, impact: "Mid Chest, Front Shoulders & Triceps" },
  { name: "Incline Bench Press (Barbell / Dumbbell)", category: "Chest", met: 5.5, impact: "Upper Chest & Front Shoulders" },
  { name: "Decline Bench Press", category: "Chest", met: 5.5, impact: "Lower Chest & Triceps" },
  { name: "Chest Flyes (Pec Deck / Cable / Dumbbell)", category: "Chest", met: 4.5, impact: "Inner & Outer Chest" },
  { name: "Push-Ups (Standard / Diamond / Incline)", category: "Chest", met: 8.0, impact: "Chest, Triceps & Core" },
  { name: "Chest Dips", category: "Chest", met: 7.0, impact: "Lower Chest, Shoulders & Triceps" },

  // --- Back ---
  { name: "Pull-Ups / Chin-Ups", category: "Back", met: 8.0, impact: "Lats, Upper Back & Biceps" },
  { name: "Lat Pulldown (Wide / Close Grip)", category: "Back", met: 5.0, impact: "Lats, Upper Back & Biceps" },
  { name: "Barbell / Dumbbell Bent-Over Row", category: "Back", met: 6.0, impact: "Mid Back, Lats & Rear Delts" },
  { name: "Seated Cable Row", category: "Back", met: 5.5, impact: "Mid Back, Rhomboids & Lats" },
  { name: "T-Bar Row", category: "Back", met: 6.0, impact: "Thick Mid Back & Lats" },
  { name: "Face Pulls", category: "Back", met: 4.0, impact: "Rear Delts, Upper Back & Posture" },
  { name: "Deadlift (Conventional / Sumo)", category: "Back", met: 7.0, impact: "Lower Back, Hamstrings, Glutes & Traps" },
  { name: "Hyperextensions (Back Extension)", category: "Back", met: 4.5, impact: "Lower Back & Glutes" },

  // --- Shoulders ---
  { name: "Overhead Shoulder Press (Barbell / Dumbbell)", category: "Shoulders", met: 5.5, impact: "Front & Side Shoulders, Triceps" },
  { name: "Arnold Press", category: "Shoulders", met: 5.5, impact: "All 3 Shoulder Heads & Triceps" },
  { name: "Lateral Raises (Dumbbell / Cable)", category: "Shoulders", met: 4.5, impact: "Side Delts (Shoulder Width)" },
  { name: "Front Raises", category: "Shoulders", met: 4.5, impact: "Front Shoulders" },
  { name: "Rear Delt Flyes (Reverse Pec Deck)", category: "Shoulders", met: 4.5, impact: "Rear Shoulders & Upper Back" },
  { name: "Shrugs (Dumbbell / Barbell)", category: "Shoulders", met: 4.5, impact: "Traps & Upper Neck" },

  // --- Arms (Biceps, Triceps, Forearms) ---
  { name: "Bicep Curls (Dumbbell / Barbell)", category: "Arms", met: 4.5, impact: "Biceps & Forearms" },
  { name: "Hammer Curls", category: "Arms", met: 4.5, impact: "Brachialis, Biceps & Forearms" },
  { name: "Preacher Curls / Concentration Curls", category: "Arms", met: 4.5, impact: "Bicep Peak" },
  { name: "Tricep Rope Pushdowns", category: "Arms", met: 4.5, impact: "Triceps (Lateral Head)" },
  { name: "Overhead Tricep Extension", category: "Arms", met: 4.5, impact: "Triceps (Long Head)" },
  { name: "Skull Crushers (EZ Bar)", category: "Arms", met: 5.0, impact: "Full Triceps" },
  { name: "Bench Dips", category: "Arms", met: 5.5, impact: "Triceps & Front Shoulders" },
  { name: "Wrist Curls / Farmer's Walk", category: "Arms", met: 4.5, impact: "Forearms & Grip Strength" },

  // --- Legs ---
  { name: "Barbell Back / Front Squats", category: "Legs", met: 6.5, impact: "Quads, Glutes & Core" },
  { name: "Bodyweight / Goblet Squats", category: "Legs", met: 5.5, impact: "Quads, Glutes & Mobility" },
  { name: "Leg Press", category: "Legs", met: 5.5, impact: "Quads & Glutes" },
  { name: "Bulgarian Split Squats", category: "Legs", met: 6.5, impact: "Quads, Glutes & Balance" },
  { name: "Lunges (Walking / Dumbbell)", category: "Legs", met: 6.0, impact: "Quads, Glutes & Hamstrings" },
  { name: "Romanian Deadlift (RDL)", category: "Legs", met: 6.0, impact: "Hamstrings, Glutes & Lower Back" },
  { name: "Leg Extensions", category: "Legs", met: 4.5, impact: "Quads (Front Thigh)" },
  { name: "Leg Curls (Seated / Lying)", category: "Legs", met: 4.5, impact: "Hamstrings (Back Thigh)" },
  { name: "Hip Thrusts / Glute Bridge", category: "Legs", met: 5.5, impact: "Glutes & Hamstrings" },
  { name: "Standing / Seated Calf Raises", category: "Legs", met: 4.0, impact: "Calves" },

  // --- Core / Abs ---
  { name: "Plank (Standard / Side)", category: "Core", met: 4.5, impact: "Deep Core, Abs & Lower Back" },
  { name: "Crunches / Bicycle Crunches", category: "Core", met: 5.0, impact: "Upper Abs & Obliques" },
  { name: "Hanging / Lying Leg Raises", category: "Core", met: 5.5, impact: "Lower Abs & Hip Flexors" },
  { name: "Russian Twists", category: "Core", met: 5.0, impact: "Obliques & Rotational Core" },
  { name: "Mountain Climbers", category: "Core", met: 8.0, impact: "Core, Cardio & Fat Burn" },
  { name: "Cable Crunches / Ab Wheel", category: "Core", met: 5.5, impact: "Full Abs & Core Strength" },

  // --- Cardio & Conditioning ---
  { name: "Casual Walking", category: "Cardio", met: 3.3, impact: "Light Cardio, Recovery & Steps" },
  { name: "Brisk Walking", category: "Cardio", met: 4.3, impact: "Cardio, Legs & Fat Burn" },
  { name: "Incline Treadmill Walk (12-3-30)", category: "Cardio", met: 6.5, impact: "Glutes, Calves & Fat Burn" },
  { name: "Jogging / Running (Moderate)", category: "Cardio", met: 8.5, impact: "Heart, Stamina, Legs & High Fat Burn" },
  { name: "Fast Running / Sprinting", category: "Cardio", met: 11.5, impact: "Explosive Speed, Stamina & Max Fat Burn" },
  { name: "HIIT / Burpees Circuit", category: "Cardio", met: 10.5, impact: "Full Body & High Fat Burn" },
  { name: "Cycling (Outdoor / Gym Bike)", category: "Cardio", met: 7.5, impact: "Quads, Calves & Cardio" },
  { name: "Elliptical / Cross Trainer", category: "Cardio", met: 6.5, impact: "Full Body Low-Impact Cardio" },
  { name: "Stair Climber / Stair Walking", category: "Cardio", met: 8.5, impact: "Glutes, Quads, Calves & Fat Burn" },
  { name: "Jump Rope (Skipping)", category: "Cardio", met: 11.5, impact: "Calves, Coordination & High Fat Burn" },
  { name: "Swimming", category: "Cardio", met: 8.0, impact: "Full Body, Back, Shoulders & Stamina" },
  { name: "General Mixed Gym Session", category: "Gym", met: 5.0, impact: "Full Body Strength & Muscle" },

  // --- Sports & Flexibility ---
  { name: "Cricket (Match / Net Practice)", category: "Sports", met: 5.5, impact: "Cardio, Shoulders, Core & Agility" },
  { name: "Football", category: "Sports", met: 8.0, impact: "Legs, Stamina & High Cardio" },
  { name: "Badminton", category: "Sports", met: 7.0, impact: "Agility, Legs, Shoulders & Cardio" },
  { name: "Basketball", category: "Sports", met: 8.0, impact: "Full Body, Jumping & Cardio" },
  { name: "Yoga / Surya Namaskar", category: "Flexibility", met: 3.5, impact: "Flexibility, Core & Stress Recovery" },
  { name: "Stretching / Mobility Routine", category: "Flexibility", met: 2.5, impact: "Joint Mobility & Muscle Recovery" }
];