import { createHash } from "node:crypto";
import AnimalListing from "../models/AnimalListing.js";
import User from "../models/User.js";

// Last column selects the matching category portrait in the bundled photo sheet.
export const animals = [
  ["Sahiwal", "Cattle", 30, 485, 245000, "Lahore", "Ravi Cattle Farm", 0],
  ["Beetal", "Goat", 16, 58, 78000, "Faisalabad", "Chenab Livestock", 1],
  ["Kajli", "Sheep", 18, 64, 92000, "Multan", "Orchard Farm", 2],
  ["Nili-Ravi", "Buffalo", 42, 620, 365000, "Karachi", "Indus Dairy", 3],
  ["Marecha", "Camel", 48, 530, 420000, "Bahawalpur", "Cholistan Ranch", 4],
  ["Cholistani", "Cattle", 28, 415, 218000, "Bahawalpur", "Cholistan Ranch", 5],
  ["Kamori", "Goat", 20, 65, 115000, "Multan", "Orchard Farm", 1],
];

export async function seedMarketplace() {
  await Promise.all([User.init(), AnimalListing.init()]);
  for (const [breed, category, ageMonths, weightKg, price, city, farmName, photo] of animals) {
    const email = farmName.toLowerCase().replaceAll(" ", ".") + "@example.invalid";
    const seller = await User.findOneAndUpdate({ email }, {
      $setOnInsert: {
        name: farmName, role: "seller",
        sellerProfile: { farmName, city, verificationStatus: "verified" },
      },
    }, { upsert: true, returnDocument: "after", timestamps: false, setDefaultsOnInsert: true });

    // Stable IDs keep subsequent seeds from duplicating or reopening reserved animals.
    const _id = createHash("sha256").update("livestock-demo:" + breed).digest("hex").slice(0, 24);
    const now = new Date();
    await AnimalListing.updateOne({ _id }, {
      $setOnInsert: {
        sellerId: seller._id, title: breed + " " + category, breed, category,
        ageMonths, weightKg, price, city, vaccinationStatus: "Vaccinated",
        images: [{ secureUrl: "/livestock.png#" + photo, publicId: "livestock-" + photo, isPrimary: true }],
        createdAt: now, updatedAt: now,
      },
    }, { upsert: true, timestamps: false, runValidators: true });
  }
}
