const DEFAULT_GYM_ID = "pr-fitness";

const DEFAULT_GYM_PROFILE = {
  id: DEFAULT_GYM_ID,
  name: "PR Fitness Gym",
  owner_name: "PR Fitness Management",
  owner_email: "",
  phone: "078370 35075",
  address: "Hotel Basant Residency, 4th Main Rd, Gandhi Nagar, Bengaluru, Karnataka 560009",
  services:
    "HIIT exercise classes, Aerobics, Crossfit, Zumba, Personal training, Adult sports, Weight training, Cycling",
  status: "active",
};

const DEFAULT_PLANS = [
  { name: "1-Day Pass", amount: 200, days: 1, icon: "☀️" },
  { name: "7-Day Trial", amount: 800, days: 7, icon: "🗓️" },
  { name: "Monthly", amount: 2000, days: 30, icon: "📅" },
  { name: "Quarterly", amount: 5000, days: 90, icon: "📆" },
  { name: "6 Months", amount: 8000, days: 180, icon: "🗃️" },
  { name: "Yearly", amount: 15000, days: 365, icon: "🏆" },
];

module.exports = {
  DEFAULT_GYM_ID,
  DEFAULT_GYM_PROFILE,
  DEFAULT_PLANS,
};
