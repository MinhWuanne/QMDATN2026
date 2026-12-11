const express = require("express");
const { authenticate, authorize } = require("../../middlewares/auth.middleware");
const controller = require("./dashboard.controller");

const router = express.Router();

router.use(authenticate, authorize("ADMIN"));
router.get("/overview", controller.getDashboardOverview);

module.exports = router;
