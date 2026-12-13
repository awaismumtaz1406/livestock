import { randomUUID } from "node:crypto";

const seeds = [
  ["Sahiwal", "Cattle", 30, 485, 245000, "Lahore", "Ravi Cattle Farm"],
  ["Beetal", "Goat", 16, 58, 78000, "Faisalabad", "Chenab Livestock"],
  ["Kajli", "Sheep", 18, 64, 92000, "Multan", "Orchard Farm"],
  ["Nili Ravi", "Buffalo", 42, 620, 365000, "Karachi", "Indus Dairy"],
  ["Marecha", "Camel", 48, 530, 420000, "Bahawalpur", "Cholistan Ranch"],
  ["Cholistani", "Cattle", 28, 415, 218000, "Islamabad", "Margalla Farms"],
];
const listings = seeds.map(
  ([breed, category, ageMonths, weightKg, price, city, name], i) => ({
    id: String(i + 1),
    title: breed + " " + category,
    breed,
    category,
    ageMonths,
    weightKg,
    price,
    city,
    vaccinationStatus: "Vaccinated",
    status: "available",
    seller: { name, verified: true },
    images: ["/livestock.png#" + i],
  }),
);
const inquiries = [];
function check(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status });
}
function field(value, label) {
  check(
    typeof value === "string" && value.trim() && value.length <= 120,
    "Invalid " + label,
  );
  return value.trim();
}
function number(value, label, min = 1) {
  check(
    (typeof value === "number" ||
      (typeof value === "string" && /^\d+$/.test(value))) &&
      Number.isSafeInteger(Number(value)) &&
      Number(value) >= min,
    "Invalid " + label,
  );
  return Number(value);
}
export function list({
  search = "",
  category = "",
  city = "",
  minPrice = 0,
  maxPrice = Number.MAX_SAFE_INTEGER,
  sort = "newest",
}) {
  const low = number(minPrice, "minimum price", 0),
    high = number(maxPrice, "maximum price", 0);
  check(
    low <= high &&
      ["newest", "asc", "desc"].includes(sort) &&
      [search, category, city].every((s) => typeof s === "string"),
    "Invalid filters",
  );
  const items = listings.filter(
    (l) =>
      (!category || category === l.category) &&
      (!city || city === l.city) &&
      l.price >= low &&
      l.price <= high &&
      [l.title, l.breed, l.city, l.seller.name, l.category]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  if (sort !== "newest")
    items.sort((a, b) => (a.price - b.price) * (sort === "asc" ? 1 : -1));
  const count = (key) => new Set(listings.map((l) => l[key])).size;
  return {
    items,
    stats: {
      farms: new Set(
        listings.filter((l) => l.seller.verified).map((l) => l.seller.name),
      ).size,
      breeds: new Set(
        listings
          .filter((l) => l.vaccinationStatus === "Vaccinated")
          .map((l) => l.breed),
      ).size,
      cities: count("city"),
    },
    categories: [...new Set(seeds.map((s) => s[1]))],
    cities: seeds.map((s) => s[5]),
  };
}
export function find(id) {
  const item = listings.find((l) => l.id === id);
  check(item, "Listing not found", 404);
  return item;
}
export function create(data = {}) {
  const { category, city, vaccinationStatus } = data;
  check(
    seeds.some((s) => s[1] === category) && seeds.some((s) => s[5] === city),
    "Invalid category or city",
  );
  check(
    ["Vaccinated", "Unknown"].includes(vaccinationStatus),
    "Invalid vaccination status",
  );
  const photo = data.images?.[0];
  check(
    Array.isArray(data.images) &&
      typeof photo === "string" &&
      photo.length <= 2048 &&
      URL.canParse(photo) &&
      new URL(photo).protocol === "https:",
    "Provide an HTTPS image URL",
  );
  const item = {
    id: randomUUID(),
    title: field(data.title, "title"),
    breed: field(data.breed, "breed"),
    category,
    city,
    ageMonths: number(data.ageMonths, "age"),
    weightKg: number(data.weightKg, "weight"),
    price: number(data.price, "price"),
    vaccinationStatus,
    status: "available",
    seller: { name: field(data.seller?.name, "farm"), verified: false },
    images: [photo],
  };
  listings.unshift(item);
  return item;
}
export function inquire(data = {}) {
  const item = find(data.listingId);
  check(["Reserve", "Inquire"].includes(data.type), "Choose a request type");
  const contact = field(data.contact, "phone");
  check(
    /^(?:\+92|0)3\d{9}$/.test(contact),
    "Enter a Pakistani mobile number like 03001234567",
  );
  const request = {
    id: randomUUID(),
    listingId: item.id,
    type: data.type,
    contact,
    status: "pending",
  };
  inquiries.push(request);
  return { id: request.id, status: request.status };
}
