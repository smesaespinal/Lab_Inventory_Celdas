import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import Database from "better-sqlite3";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const db = new Database("inventory.db");

// Initialize database
db.exec(`
  CREATE TABLE IF NOT EXISTS inventory (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    quantity REAL NOT NULL DEFAULT 0,
    unit TEXT DEFAULT 'uds',
    location TEXT,
    category TEXT,
    description TEXT
  )
`);

// Migration: Add unit column if it doesn't exist
const tableInfo = db.prepare("PRAGMA table_info(inventory)").all() as any[];
const hasUnitColumn = tableInfo.some(col => col.name === 'unit');
if (!hasUnitColumn) {
  db.exec("ALTER TABLE inventory ADD COLUMN unit TEXT DEFAULT 'uds'");
}

// Seed initial data if empty
const count = db.prepare("SELECT count(*) as count FROM inventory").get() as { count: number };
if (count.count === 0) {
  const insert = db.prepare("INSERT INTO inventory (name, quantity, unit, location, category, description) VALUES (?, ?, ?, ?, ?, ?)");
  insert.run("Vaso de precipitado 250ml", 15, "uds", "Estante A1", "Vidrio", "Vaso de borosilicato");
  insert.run("Tubo de ensayo", 50, "uds", "Cajón B2", "Vidrio", "Tubos estándar 16x150mm");
  insert.run("Acetona", 5, "L", "Armario de Inflamables", "Reactivos", "Grado analítico");
  insert.run("Pipeta Pasteur", 100, "uds", "Cajón B1", "Plástico", "Pipetas desechables");
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Routes
  app.get("/api/inventory", (req, res) => {
    const items = db.prepare("SELECT * FROM inventory").all();
    res.json(items);
  });

  app.post("/api/inventory", (req, res) => {
    const { name, quantity, unit, location, category, description } = req.body;
    const info = db.prepare(
      "INSERT INTO inventory (name, quantity, unit, location, category, description) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(name, quantity || 0, unit || "uds", location, category, description);
    res.json({ id: info.lastInsertRowid, ...req.body });
  });

  app.delete("/api/inventory/:id", (req, res) => {
    db.prepare("DELETE FROM inventory WHERE id = ?").run(req.params.id);
    res.json({ success: true });
  });

  app.post("/api/inventory/delete-bulk", (req, res) => {
    const { ids } = req.body;
    if (!Array.isArray(ids)) {
      return res.status(400).json({ error: "Se esperaba un array de IDs" });
    }

    const deleteStmt = db.prepare("DELETE FROM inventory WHERE id = ?");
    const transaction = db.transaction((idList) => {
      for (const id of idList) {
        deleteStmt.run(id);
      }
    });

    transaction(ids);
    res.json({ success: true, count: ids.length });
  });

  app.post("/api/inventory/bulk", (req, res) => {
    const items = req.body; // Array of items
    if (!Array.isArray(items)) {
      return res.status(400).json({ error: "Se esperaba un array de ítems" });
    }

    const insert = db.prepare(
      "INSERT INTO inventory (name, quantity, unit, location, category, description) VALUES (?, ?, ?, ?, ?, ?)"
    );

    const transaction = db.transaction((data) => {
      for (const item of data) {
        insert.run(
          item.name || "Sin nombre",
          item.quantity || 0,
          item.unit || "uds",
          item.location || "",
          item.category || "",
          item.description || ""
        );
      }
    });

    transaction(items);
    res.json({ success: true, count: items.length });
  });

  app.patch("/api/inventory/:id/stock", (req, res) => {
    const { amount, operation } = req.body; // amount is positive, operation is 'add' or 'remove'
    const item = db.prepare("SELECT * FROM inventory WHERE id = ?").get(req.params.id) as any;
    
    if (!item) {
      return res.status(404).json({ error: "Item no encontrado" });
    }

    let newQuantity = item.quantity;
    if (operation === "add") {
      newQuantity += amount;
    } else if (operation === "remove") {
      newQuantity -= amount;
      if (newQuantity < 0) {
        return res.status(400).json({ error: "Stock insuficiente" });
      }
    }

    db.prepare("UPDATE inventory SET quantity = ? WHERE id = ?").run(newQuantity, req.params.id);
    res.json({ id: item.id, name: item.name, newQuantity });
  });

  app.put("/api/inventory/:id", (req, res) => {
    const { quantity, unit, location, description } = req.body;
    const item = db.prepare("SELECT * FROM inventory WHERE id = ?").get(req.params.id) as any;

    if (!item) {
      return res.status(404).json({ error: "Item no encontrado" });
    }

    db.prepare(
      "UPDATE inventory SET quantity = ?, unit = ?, location = ?, description = ? WHERE id = ?"
    ).run(
      quantity ?? item.quantity, 
      unit ?? item.unit,
      location ?? item.location, 
      description ?? item.description, 
      req.params.id
    );

    res.json({ success: true, id: req.params.id });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
