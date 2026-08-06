"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isPostgresAvailable = exports.pool = exports.db = void 0;
exports.initDatabase = initDatabase;
const node_postgres_1 = require("drizzle-orm/node-postgres");
const pg_1 = __importDefault(require("pg"));
const dotenv = __importStar(require("dotenv"));
const schema = __importStar(require("./schema.js"));
dotenv.config();
const connectionString = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/electricity_db';
let pool = null;
exports.pool = pool;
let db = null;
exports.db = db;
let isPostgresAvailable = false;
exports.isPostgresAvailable = isPostgresAvailable;
try {
    exports.pool = pool = new pg_1.default.Pool({
        connectionString,
        connectionTimeoutMillis: 2000,
        max: 10,
    });
    exports.db = db = (0, node_postgres_1.drizzle)(pool, { schema });
}
catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.warn('⚠️  Failed to initialize PostgreSQL pool. Falling back to In-Memory store.');
    console.warn(`Reason: ${msg}`);
}
/** Await DB readiness before seeding or serving grid data */
async function initDatabase() {
    if (!pool)
        return;
    try {
        await pool.query('SELECT 1');
        exports.isPostgresAvailable = isPostgresAvailable = true;
        console.log('⚡ Connected to PostgreSQL via Drizzle ORM successfully.');
    }
    catch (err) {
        exports.isPostgresAvailable = isPostgresAvailable = false;
        const msg = err instanceof Error ? err.message : String(err);
        console.warn('⚠️  PostgreSQL connection failed. Falling back to In-Memory store for grid simulation.');
        console.warn(`Reason: ${msg}`);
    }
}
