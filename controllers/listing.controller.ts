import type { Request, Response } from "express";
import { Listing } from "../models/listing.model";
import { getRedis } from "../redis/redis";

export const searchListings = async (req: Request, res: Response) => {
  try {
    const {
      city,
      minPrice,
      maxPrice,
      bedroomBucket,
      areaBucket,
      propertyType,
      lat,
      lng,
      radius,
      sort = "latest",
      page = "1",
      limit = "20",
    } = req.query;

    // ── Input sanitization ──
    const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 50);
    const safePage = Math.min(Math.max(Number(page) || 1, 1), 100);
    const skip = (safePage - 1) * safeLimit;

    // ── Build query ──
    const query: Record<string, unknown> = {
      status: "Active",
    };

    // City — prefix match (case-insensitive)
    if (city && typeof city === "string") {
      query.city = new RegExp(`^${city.trim()}`, "i");
    }

    // Bucket filters — equality match on precomputed fields
    if (bedroomBucket && typeof bedroomBucket === "string") {
      query.bedroomBucket = bedroomBucket;
    }
    if (areaBucket && typeof areaBucket === "string") {
      query.areaBucket = areaBucket;
    }

    // Property type
    if (propertyType && typeof propertyType === "string") {
      query.propertyType = propertyType;
    }

    // Hybrid price range filtering
    if (minPrice || maxPrice) {
      const priceFilter: Record<string, number> = {};
      if (minPrice) priceFilter.$gte = Number(minPrice);
      if (maxPrice) priceFilter.$lte = Number(maxPrice);
      if (Object.keys(priceFilter).length > 0) {
        query.price = priceFilter;
      }
    }

    // Geo search — $nearSphere with max distance in meters
    if (lat && lng) {
      const parsedLat = Number(lat);
      const parsedLng = Number(lng);
      const parsedRadius = Number(radius) || 5000; // default 5km

      if (!isNaN(parsedLat) && !isNaN(parsedLng)) {
        // Use $geoWithin with $centerSphere to allow combining with other sorts (e.g. price)
        // Earth radius in meters is approx 6378100
        const radiusInRadians = parsedRadius / 6378100;
        
        query["location.coordinates"] = {
          $geoWithin: {
            $centerSphere: [[parsedLng, parsedLat], radiusInRadians],
          },
        };
      }
    }

    // ── Sorting ──
    let sortOption: Record<string, 1 | -1> = {};
    if (sort === "price_asc") sortOption = { price: 1, _id: 1 };
    else if (sort === "price_desc") sortOption = { price: -1, _id: 1 };
    else sortOption = { createdAt: -1, _id: 1 };

    // ── Redis cache ──
    const redis = getRedis();
    // Sort query keys to ensure stable cache key regardless of param order
    const sortedQuery = Object.keys(req.query)
      .sort()
      .reduce((obj: any, key) => {
        obj[key] = req.query[key];
        return obj;
      }, {});
    const cacheKey = `search:${JSON.stringify(sortedQuery)}`;

    const cached = await redis.get(cacheKey);
    if (cached) {
      return res.json(JSON.parse(cached));
    }

    // ── Query DB ──
    const [listings, total] = await Promise.all([
      Listing.find(query)
        .select(
          "price city bedrooms bathrooms area images location propertyType title address priceBucket bedroomBucket areaBucket"
        )
        .sort(sortOption)
        .skip(skip)
        .limit(safeLimit)
        .lean(),
      Listing.countDocuments(query),
    ]);

    const response = {
      total,
      page: safePage,
      limit: safeLimit,
      results: listings,
    };

    // Cache for 60 seconds
    await redis.set(cacheKey, JSON.stringify(response), "EX", 60);

    res.json(response);
  } catch (err) {
    console.error("Search error:", err);
    res.status(500).json({ message: "Search failed" });
  }
};
