import mongoose from 'mongoose';
mongoose.connect('mongodb://localhost:27017/ddf');
const Listing = mongoose.model("Listing", new mongoose.Schema({}, { strict: false }));
try {
  await Listing.find({ status: "Active", city: /^Richmond$/i })
    .select("price city bedrooms")
    .sort({ createdAt: -1, _id: 1 })
    .skip(1980)
    .limit(20)
    .lean();
  console.log("Success");
} catch(e) {
  console.error(e.message);
}
process.exit(0);
