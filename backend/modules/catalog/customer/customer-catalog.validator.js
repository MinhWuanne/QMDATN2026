const ALLOWED_SORTS = new Set([
    "newest",
    "oldest",
    "price_asc",
    "price_desc",
    "name_asc",
    "name_desc",
]);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SLUG_OR_ID_PATTERN = /^[a-zA-Z0-9-]+$/;

function sendValidationError(res, message) {
    return res.status(400).json({ success: false, message });
}
function isValidUuid(value) {
    return typeof value === "string" && UUID_PATTERN.test(value);
}
function parseOptionalPrice(value, field, res) {
    if (value === undefined || value === "") return undefined;
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 999999999999.99) {
        sendValidationError(res, field + " phải là số tiền không âm hợp lệ.");
        return null;
    }
    return parsed;
}

function validateListQuery(req, res, next) {
    const query = req.query || {};
    const page = Number(query.page ?? 1);
    const limit = Number(query.limit ?? 12);
    if (!Number.isInteger(page) || page < 1 || page > 100000) {
        return sendValidationError(res, "page phải là số nguyên lớn hơn hoặc bằng 1.");
    }
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
        return sendValidationError(res, "limit phải là số nguyên từ 1 đến 50.");
    }

    const sort = String(query.sort || "newest");
    if (!ALLOWED_SORTS.has(sort)) {
        return sendValidationError(res, "sort không hợp lệ.");
    }
    for (const field of ["categoryId", "brandId"]) {
        if (query[field] !== undefined && !isValidUuid(query[field])) {
            return sendValidationError(res, field + " phải là UUID hợp lệ.");
        }
    }
    if (query.search !== undefined &&
        (typeof query.search !== "string" || query.search.length > 200)) {
        return sendValidationError(res, "search không hợp lệ hoặc vượt quá 200 ký tự.");
    }
    const minPrice = parseOptionalPrice(query.minPrice, "minPrice", res);
    if (minPrice === null) return;
    const maxPrice = parseOptionalPrice(query.maxPrice, "maxPrice", res);
    if (maxPrice === null) return;
    if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
        return sendValidationError(res, "Giá tối thiểu không được lớn hơn giá tối đa.");
    }
    if (query.color !== undefined &&
        (typeof query.color !== "string" || query.color.length > 60)) {
        return sendValidationError(res, "color không hợp lệ hoặc vượt quá 60 ký tự.");
    }
    if (query.variant !== undefined &&
        (typeof query.variant !== "string" || query.variant.length > 80)) {
        return sendValidationError(res, "variant không hợp lệ hoặc vượt quá 80 ký tự.");
    }
    if (query.inStock !== undefined &&
        !["true", "false"].includes(String(query.inStock).toLowerCase())) {
        return sendValidationError(res, "inStock chỉ được là true hoặc false.");
    }
    if (query.featured !== undefined &&
        !["true", "false"].includes(String(query.featured).toLowerCase())) {
        return sendValidationError(res, "featured chỉ được là true hoặc false.");
    }

    res.locals.customerCatalogQuery = {
        page,
        limit,
        sort,
        search: typeof query.search === "string" ? query.search.trim() : "",
        categoryId: query.categoryId,
        brandId: query.brandId,
        minPrice,
        maxPrice,
        color: typeof query.color === "string" ? query.color.trim() : "",
        variant: typeof query.variant === "string" ? query.variant.trim() : "",
        inStock: query.inStock === undefined ? undefined : String(query.inStock).toLowerCase() === "true",
        featured: query.featured === undefined ? undefined : String(query.featured).toLowerCase() === "true",
    };
    return next();
}

function validateIdentifier(req, res, next) {
    const identifier = req.params.identifier;
    if (typeof identifier !== "string" || !identifier.trim() ||
        identifier.length > 200 || !SLUG_OR_ID_PATTERN.test(identifier)) {
        return sendValidationError(res, "Mã hoặc slug sản phẩm không hợp lệ.");
    }
    return next();
}

module.exports = { validateListQuery, validateIdentifier };
