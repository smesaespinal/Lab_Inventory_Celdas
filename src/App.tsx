import React, { useState, useEffect } from "react";
import { 
  Search, 
  Plus, 
  Trash2, 
  Package, 
  MapPin, 
  Tag, 
  ArrowUpRight, 
  ArrowDownRight,
  Loader2,
  X,
  Upload,
  FileText,
  Download,
  Edit2
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import * as XLSX from "xlsx";
import { searchInventory, InventoryItem } from "./lib/gemini";

export default function App() {
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [filteredInventory, setFilteredInventory] = useState<InventoryItem[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [isBulkImporting, setIsBulkImporting] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [newItem, setNewItem] = useState({
    name: "",
    quantity: 0,
    unit: "uds",
    location: "",
    category: "",
    description: ""
  });
  const [adjustingItem, setAdjustingItem] = useState<InventoryItem | null>(null);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [adjustAmount, setAdjustAmount] = useState(0);
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState<{ id: number | 'bulk', name: string } | null>(null);

  useEffect(() => {
    fetchInventory();
  }, []);

  useEffect(() => {
    if (searchQuery.trim() === "") {
      setFilteredInventory(inventory);
    }
  }, [searchQuery, inventory]);

  const fetchInventory = async () => {
    const res = await fetch("/api/inventory");
    const data = await res.json();
    setInventory(data);
    setFilteredInventory(data);
    setSelectedIds([]);
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    
    setIsSearching(true);
    try {
      const results = await searchInventory(searchQuery, inventory);
      setFilteredInventory(results);
    } finally {
      setIsSearching(false);
    }
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/inventory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newItem)
    });
    if (res.ok) {
      fetchInventory();
      setIsAdding(false);
      setNewItem({ name: "", quantity: 0, unit: "uds", location: "", category: "", description: "" });
      showNotification("Item agregado con éxito", "success");
    }
  };

  const handleBulkImport = async () => {
    if (!importFile) {
      showNotification("Por favor selecciona un archivo CSV o Excel", "error");
      return;
    }

    const reader = new FileReader();
    reader.onload = async (e) => {
      const data = e.target?.result;
      try {
        let items: any[] = [];
        const fileName = importFile.name.toLowerCase();

        if (fileName.endsWith(".xlsx") || fileName.endsWith(".xls")) {
          const workbook = XLSX.read(data, { type: "binary" });
          const firstSheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[firstSheetName];
          const jsonData = XLSX.utils.sheet_to_json(worksheet);

              items = jsonData.map((row: any) => {
                const item: any = {};
                Object.keys(row).forEach((key) => {
                  const lowerKey = key.toLowerCase();
                  if (lowerKey === "nombre" || lowerKey === "name") item.name = row[key];
                  if (lowerKey === "cantidad" || lowerKey === "quantity") item.quantity = Number(row[key]) || 0;
                  if (lowerKey === "unidad" || lowerKey === "unit") item.unit = row[key];
                  if (lowerKey === "ubicacion" || lowerKey === "location") item.location = row[key];
                  if (lowerKey === "categoria" || lowerKey === "category") item.category = row[key];
                  if (lowerKey === "descripcion" || lowerKey === "description") item.description = row[key];
                });
                return item;
              });
        } else {
          // Fallback to CSV
          const text = data as string;
          const lines = text.trim().split("\n");
          if (lines.length < 2) {
            showNotification("El archivo debe tener al menos una cabecera y una fila de datos", "error");
            return;
          }

          const headers = lines[0].split(",").map(h => h.trim().toLowerCase());
          items = lines.slice(1).map(line => {
            const values = line.split(",").map(v => v.trim());
            const item: any = {};
            headers.forEach((header, index) => {
              if (header === "nombre" || header === "name") item.name = values[index];
              if (header === "cantidad" || header === "quantity") item.quantity = Number(values[index]) || 0;
              if (header === "unidad" || header === "unit") item.unit = values[index];
              if (header === "ubicacion" || header === "location") item.location = values[index];
              if (header === "categoria" || header === "category") item.category = values[index];
              if (header === "descripcion" || header === "description") item.description = values[index];
            });
            return item;
          });
        }

        const res = await fetch("/api/inventory/bulk", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(items)
        });

        if (res.ok) {
          const result = await res.json();
          fetchInventory();
          setIsBulkImporting(false);
          setImportFile(null);
          showNotification(`Se han importado ${result.count} ítems correctamente`, "success");
        } else {
          showNotification("Error en la importación masiva", "error");
        }
      } catch (error) {
        showNotification("Error al procesar el archivo", "error");
      }
    };

    if (importFile.name.toLowerCase().endsWith(".csv")) {
      reader.readAsText(importFile);
    } else {
      reader.readAsBinaryString(importFile);
    }
  };

  const handleDownloadExcel = () => {
    if (inventory.length === 0) {
      showNotification("No hay datos para descargar", "error");
      return;
    }

    const data = inventory.map(item => ({
      Nombre: item.name,
      Cantidad: item.quantity,
      Unidad: item.unit,
      Ubicacion: item.location,
      Categoria: item.category,
      Descripcion: item.description
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Inventario");
    
    XLSX.writeFile(workbook, `inventario_laboratorio_${new Date().toISOString().split('T')[0]}.xlsx`);
    showNotification("Inventario descargado con éxito", "success");
  };

  const confirmDelete = async () => {
    if (!deleteConfirmation) return;

    if (deleteConfirmation.id === 'bulk') {
      const res = await fetch("/api/inventory/delete-bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedIds })
      });
      if (res.ok) {
        fetchInventory();
        showNotification(`${selectedIds.length} ítems eliminados`, "success");
      }
    } else {
      const res = await fetch(`/api/inventory/${deleteConfirmation.id}`, { method: "DELETE" });
      if (res.ok) {
        fetchInventory();
        showNotification("Item eliminado", "success");
      }
    }
    setDeleteConfirmation(null);
  };

  const handleAdjustStock = async (operation: "add" | "remove") => {
    if (!adjustingItem) return;
    const res = await fetch(`/api/inventory/${adjustingItem.id}/stock`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: adjustAmount, operation })
    });
    
    const data = await res.json();
    if (res.ok) {
      fetchInventory();
      setAdjustingItem(null);
      setAdjustAmount(0);
      showNotification(`Inventario actualizado: ${data.name} - Nueva cantidad: ${data.newQuantity}`, "success");
    } else {
      showNotification(data.error || "Error al actualizar stock", "error");
    }
  };

  const handleUpdateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;

    const res = await fetch(`/api/inventory/${editingItem.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        quantity: editingItem.quantity,
        unit: editingItem.unit,
        location: editingItem.location,
        description: editingItem.description
      })
    });

    if (res.ok) {
      fetchInventory();
      setEditingItem(null);
      showNotification("Item actualizado con éxito", "success");
    } else {
      showNotification("Error al actualizar el ítem", "error");
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredInventory.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredInventory.map(i => i.id));
    }
  };

  const showNotification = (text: string, type: "success" | "error") => {
    setMessage({ text, type });
    setTimeout(() => setMessage(null), 5000);
  };

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 font-sans p-4 md:p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between mb-8 gap-4">
          <div>
            <h1 className="text-4xl font-bold tracking-tight text-stone-900">LabInventory AI</h1>
            <p className="text-stone-500 mt-1 italic font-serif">Gestión inteligente de recursos de laboratorio</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button 
              onClick={handleDownloadExcel}
              className="flex items-center justify-center gap-2 bg-white border border-stone-200 text-stone-600 px-4 py-3 rounded-xl hover:bg-stone-50 transition-colors shadow-sm"
              title="Descargar Inventario Completo"
            >
              <Download size={20} />
              <span className="hidden sm:inline">Descargar Excel</span>
            </button>
            <button 
              onClick={() => setIsBulkImporting(true)}
              className="flex items-center justify-center gap-2 bg-white border border-stone-200 text-stone-600 px-4 py-3 rounded-xl hover:bg-stone-50 transition-colors shadow-sm"
            >
              <Upload size={20} />
              <span className="hidden sm:inline">Importar Excel/CSV</span>
            </button>
            <button 
              onClick={() => setIsAdding(true)}
              className="flex items-center justify-center gap-2 bg-stone-900 text-white px-6 py-3 rounded-xl hover:bg-stone-800 transition-colors shadow-sm"
            >
              <Plus size={20} />
              <span>Agregar Ítem</span>
            </button>
          </div>
        </header>

        {/* Search Bar */}
        <div className="mb-6">
          <form onSubmit={handleSearch} className="relative group">
            <input 
              type="text" 
              placeholder="Busca por nombre, categoría o términos similares..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-white border border-stone-200 rounded-2xl py-4 pl-14 pr-4 shadow-sm focus:outline-none focus:ring-2 focus:ring-stone-900/10 transition-all text-lg"
            />
            <Search className="absolute left-5 top-1/2 -translate-y-1/2 text-stone-400 group-focus-within:text-stone-900 transition-colors" size={24} />
            {isSearching && (
              <div className="absolute right-5 top-1/2 -translate-y-1/2 flex items-center gap-2 text-stone-400">
                <Loader2 className="animate-spin" size={20} />
                <span className="text-sm font-medium">Buscando...</span>
              </div>
            )}
          </form>
        </div>

        {/* Bulk Actions */}
        <AnimatePresence>
          {selectedIds.length > 0 && (
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              className="mb-6 flex items-center justify-between bg-stone-900 text-white p-4 rounded-2xl shadow-lg"
            >
              <div className="flex items-center gap-4">
                <span className="font-bold">{selectedIds.length} seleccionados</span>
                <button 
                  onClick={() => setSelectedIds([])}
                  className="text-stone-400 hover:text-white text-sm underline"
                >
                  Desmarcar todos
                </button>
              </div>
              <button 
                onClick={() => setDeleteConfirmation({ id: 'bulk', name: `${selectedIds.length} ítems` })}
                className="flex items-center gap-2 bg-rose-500 hover:bg-rose-600 text-white px-4 py-2 rounded-xl transition-colors font-bold"
              >
                <Trash2 size={18} />
                Eliminar Seleccionados
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Notification */}
        <AnimatePresence>
          {message && (
            <motion.div 
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className={`mb-6 p-4 rounded-xl border ${
                message.type === "success" ? "bg-emerald-50 border-emerald-100 text-emerald-800" : "bg-rose-50 border-rose-100 text-rose-800"
              } flex items-center justify-between`}
            >
              <p className="font-medium">{message.text}</p>
              <button onClick={() => setMessage(null)}><X size={18} /></button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Inventory List View */}
        <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200">
                  <th className="p-4 w-12 text-center">
                    <input 
                      type="checkbox" 
                      className="w-4 h-4 rounded border-stone-300 text-stone-900 focus:ring-stone-900"
                      checked={selectedIds.length === filteredInventory.length && filteredInventory.length > 0}
                      onChange={toggleSelectAll}
                    />
                  </th>
                  <th className="p-4 text-xs font-bold uppercase text-stone-400 tracking-wider">Ítem</th>
                  <th className="p-4 text-xs font-bold uppercase text-stone-400 tracking-wider">Categoría</th>
                  <th className="p-4 text-xs font-bold uppercase text-stone-400 tracking-wider">Descripción</th>
                  <th className="p-4 text-xs font-bold uppercase text-stone-400 tracking-wider">Ubicación</th>
                  <th className="p-4 text-xs font-bold uppercase text-stone-400 tracking-wider text-center">Stock</th>
                  <th className="p-4 text-xs font-bold uppercase text-stone-400 tracking-wider text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredInventory.map((item) => (
                  <tr 
                    key={item.id} 
                    className={`border-b border-stone-100 hover:bg-stone-50/50 transition-colors ${selectedIds.includes(item.id) ? 'bg-stone-50' : ''}`}
                  >
                    <td className="p-4 text-center">
                      <input 
                        type="checkbox" 
                        className="w-4 h-4 rounded border-stone-300 text-stone-900 focus:ring-stone-900"
                        checked={selectedIds.includes(item.id)}
                        onChange={() => toggleSelect(item.id)}
                      />
                    </td>
                    <td className="p-4">
                      <div className="font-bold text-stone-900">{item.name}</div>
                    </td>
                    <td className="p-4">
                      <span className="inline-flex items-center gap-1 bg-stone-100 px-2 py-1 rounded text-xs font-medium text-stone-600">
                        <Tag size={10} /> {item.category}
                      </span>
                    </td>
                    <td className="p-4">
                      <div className="text-sm text-stone-600 max-w-xs truncate" title={item.description}>
                        {item.description || <span className="text-stone-300 italic">Sin descripción</span>}
                      </div>
                    </td>
                    <td className="p-4 text-sm text-stone-600">
                      <div className="flex items-center gap-1">
                        <MapPin size={12} /> {item.location}
                      </div>
                    </td>
                    <td className="p-4 text-center">
                      <div className={`font-mono font-bold text-lg ${item.quantity <= 5 ? 'text-rose-600' : 'text-stone-900'}`}>
                        {item.quantity} <span className="text-xs font-sans text-stone-400 font-normal">{item.unit}</span>
                      </div>
                    </td>
                    <td className="p-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button 
                          onClick={() => setEditingItem(item)}
                          className="p-2 text-stone-400 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition-all"
                          title="Editar Ítem"
                        >
                          <Edit2 size={18} />
                        </button>
                        <button 
                          onClick={() => setAdjustingItem(item)}
                          className="p-2 text-stone-400 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition-all"
                          title="Ajustar Stock"
                        >
                          <Package size={18} />
                        </button>
                        <button 
                          onClick={() => setDeleteConfirmation({ id: item.id, name: item.name })}
                          className="p-2 text-stone-300 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-all"
                          title="Eliminar"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          
          {filteredInventory.length === 0 && (
            <div className="text-center py-20">
              <Package className="mx-auto text-stone-200 mb-4" size={64} />
              <p className="text-stone-500 font-serif italic text-xl">No se encontraron ítems.</p>
            </div>
          )}
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {deleteConfirmation && (
          <div className="fixed inset-0 bg-stone-900/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl p-8 w-full max-w-sm shadow-2xl text-center"
            >
              <div className="w-16 h-16 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto mb-4">
                <Trash2 size={32} />
              </div>
              <h2 className="text-2xl font-bold mb-2">¿Confirmar eliminación?</h2>
              <p className="text-stone-500 mb-8">
                Estás a punto de eliminar <span className="font-bold text-stone-900">{deleteConfirmation.name}</span>. Esta acción no se puede deshacer.
              </p>
              <div className="flex gap-3">
                <button 
                  onClick={() => setDeleteConfirmation(null)}
                  className="flex-1 bg-stone-100 text-stone-600 py-3 rounded-xl font-bold hover:bg-stone-200 transition-colors"
                >
                  Cancelar
                </button>
                <button 
                  onClick={confirmDelete}
                  className="flex-1 bg-rose-500 text-white py-3 rounded-xl font-bold hover:bg-rose-600 transition-colors"
                >
                  Eliminar
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Bulk Import Modal */}
      <AnimatePresence>
        {isBulkImporting && (
          <div className="fixed inset-0 bg-stone-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl p-8 w-full max-w-md shadow-2xl"
            >
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h2 className="text-2xl font-bold">Importar Excel/CSV</h2>
                  <p className="text-stone-500 text-sm">Selecciona un archivo .xlsx o .csv para cargar</p>
                </div>
                <button onClick={() => setIsBulkImporting(false)} className="text-stone-400 hover:text-stone-900"><X /></button>
              </div>
              
              <div className="mb-6">
                <div className="bg-stone-50 p-4 rounded-xl mb-4 border border-stone-100">
                  <p className="text-xs font-bold text-stone-400 uppercase mb-2 flex items-center gap-2">
                    <FileText size={14} /> Formato esperado (Cabeceras):
                  </p>
                  <code className="text-xs text-stone-600 block bg-white p-2 rounded border border-stone-200">
                    nombre, cantidad, unidad, ubicacion, categoria, descripcion
                  </code>
                </div>
                
                <div className="mt-6">
                  <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-stone-200 border-dashed rounded-2xl cursor-pointer bg-stone-50 hover:bg-stone-100 transition-colors">
                    <div className="flex flex-col items-center justify-center pt-5 pb-6">
                      <Upload className="w-8 h-8 mb-3 text-stone-400" />
                      <p className="mb-2 text-sm text-stone-500">
                        <span className="font-bold">Haz clic para subir</span> o arrastra y suelta
                      </p>
                      <p className="text-xs text-stone-400">Archivos .xlsx, .xls o .csv</p>
                    </div>
                    <input 
                      type="file" 
                      className="hidden" 
                      accept=".xlsx,.xls,.csv"
                      onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                    />
                  </label>
                  {importFile && (
                    <div className="mt-4 p-3 bg-stone-100 rounded-xl flex items-center justify-between">
                      <div className="flex items-center gap-2 overflow-hidden">
                        <FileText className="text-stone-500 shrink-0" size={18} />
                        <span className="text-sm font-medium truncate">{importFile.name}</span>
                      </div>
                      <button onClick={() => setImportFile(null)} className="text-stone-400 hover:text-rose-500"><X size={16} /></button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex gap-4">
                <button 
                  onClick={() => setIsBulkImporting(false)}
                  className="flex-1 bg-stone-100 text-stone-600 py-4 rounded-xl font-bold hover:bg-stone-200 transition-colors"
                >
                  Cancelar
                </button>
                <button 
                  onClick={handleBulkImport}
                  disabled={!importFile}
                  className={`flex-1 py-4 rounded-xl font-bold transition-colors flex items-center justify-center gap-2 ${
                    importFile ? "bg-stone-900 text-white hover:bg-stone-800" : "bg-stone-200 text-stone-400 cursor-not-allowed"
                  }`}
                >
                  <Upload size={20} />
                  Importar Archivo
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Add Item Modal */}
      <AnimatePresence>
        {isAdding && (
          <div className="fixed inset-0 bg-stone-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl p-8 w-full max-w-md shadow-2xl"
            >
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-2xl font-bold">Nuevo Elemento</h2>
                <button onClick={() => setIsAdding(false)} className="text-stone-400 hover:text-stone-900"><X /></button>
              </div>
              <form onSubmit={handleAddItem} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-stone-400 mb-1">Nombre</label>
                  <input 
                    required
                    type="text" 
                    className="w-full border border-stone-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-stone-900/10"
                    value={newItem.name}
                    onChange={e => setNewItem({...newItem, name: e.target.value})}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold uppercase text-stone-400 mb-1">Cantidad Inicial</label>
                    <input 
                      type="number" 
                      className="w-full border border-stone-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-stone-900/10"
                      value={newItem.quantity}
                      onChange={e => setNewItem({...newItem, quantity: Number(e.target.value)})}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-stone-400 mb-1">Unidad</label>
                    <select 
                      className="w-full border border-stone-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-stone-900/10 bg-white"
                      value={newItem.unit}
                      onChange={e => setNewItem({...newItem, unit: e.target.value})}
                    >
                      <option value="uds">uds</option>
                      <option value="g">g</option>
                      <option value="kg">kg</option>
                      <option value="ml">ml</option>
                      <option value="L">L</option>
                      <option value="mg">mg</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-stone-400 mb-1">Categoría</label>
                  <input 
                    type="text" 
                    className="w-full border border-stone-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-stone-900/10"
                    value={newItem.category}
                    onChange={e => setNewItem({...newItem, category: e.target.value})}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-stone-400 mb-1">Ubicación</label>
                  <input 
                    type="text" 
                    className="w-full border border-stone-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-stone-900/10"
                    value={newItem.location}
                    onChange={e => setNewItem({...newItem, location: e.target.value})}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-stone-400 mb-1">Descripción</label>
                  <textarea 
                    className="w-full border border-stone-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-stone-900/10 h-24"
                    value={newItem.description}
                    onChange={e => setNewItem({...newItem, description: e.target.value})}
                  />
                </div>
                <button type="submit" className="w-full bg-stone-900 text-white py-4 rounded-xl font-bold hover:bg-stone-800 transition-colors mt-4">
                  Guardar en Inventario
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Adjust Stock Modal */}
      <AnimatePresence>
        {adjustingItem && (
          <div className="fixed inset-0 bg-stone-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl p-8 w-full max-w-md shadow-2xl"
            >
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h2 className="text-2xl font-bold">Ajustar Stock</h2>
                  <p className="text-stone-500">{adjustingItem.name}</p>
                </div>
                <button onClick={() => setAdjustingItem(null)} className="text-stone-400 hover:text-stone-900"><X /></button>
              </div>
              
              <div className="bg-stone-50 p-6 rounded-2xl mb-8 text-center">
                <span className="text-xs uppercase tracking-wider text-stone-400 font-bold">Stock Actual</span>
                <p className="text-5xl font-mono font-bold text-stone-900">
                  {adjustingItem.quantity} <span className="text-xl font-sans text-stone-400 font-normal">{adjustingItem.unit}</span>
                </p>
              </div>

              <div className="mb-8">
                <label className="block text-xs font-bold uppercase text-stone-400 mb-2 text-center">Cantidad a modificar</label>
                <input 
                  type="number" 
                  min="0"
                  className="w-full border-b-2 border-stone-200 text-4xl font-mono text-center focus:outline-none focus:border-stone-900 py-2"
                  value={adjustAmount}
                  onChange={e => setAdjustAmount(Math.max(0, Number(e.target.value)))}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <button 
                  onClick={() => handleAdjustStock("remove")}
                  className="flex items-center justify-center gap-2 bg-rose-50 text-rose-700 py-4 rounded-2xl font-bold hover:bg-rose-100 transition-colors"
                >
                  <ArrowDownRight size={20} />
                  Retirar
                </button>
                <button 
                  onClick={() => handleAdjustStock("add")}
                  className="flex items-center justify-center gap-2 bg-emerald-50 text-emerald-700 py-4 rounded-2xl font-bold hover:bg-emerald-100 transition-colors"
                >
                  <ArrowUpRight size={20} />
                  Añadir
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Edit Item Modal */}
      <AnimatePresence>
        {editingItem && (
          <div className="fixed inset-0 bg-stone-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl p-8 w-full max-w-md shadow-2xl"
            >
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h2 className="text-2xl font-bold">Editar Ítem</h2>
                  <p className="text-stone-500">{editingItem.name}</p>
                </div>
                <button onClick={() => setEditingItem(null)} className="text-stone-400 hover:text-stone-900"><X /></button>
              </div>
              
              <form onSubmit={handleUpdateItem} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-stone-400 mb-1">Nombre (No editable)</label>
                  <input 
                    disabled
                    type="text" 
                    className="w-full bg-stone-50 border border-stone-200 rounded-xl p-3 text-stone-400 cursor-not-allowed"
                    value={editingItem.name}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold uppercase text-stone-400 mb-1">Stock</label>
                    <input 
                      type="number" 
                      className="w-full border border-stone-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-stone-900/10"
                      value={editingItem.quantity}
                      onChange={e => setEditingItem({...editingItem, quantity: Number(e.target.value)})}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-stone-400 mb-1">Unidad</label>
                    <select 
                      className="w-full border border-stone-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-stone-900/10 bg-white"
                      value={editingItem.unit}
                      onChange={e => setEditingItem({...editingItem, unit: e.target.value})}
                    >
                      <option value="uds">uds</option>
                      <option value="g">g</option>
                      <option value="kg">kg</option>
                      <option value="ml">ml</option>
                      <option value="L">L</option>
                      <option value="mg">mg</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-stone-400 mb-1">Categoría (No editable)</label>
                  <input 
                    disabled
                    type="text" 
                    className="w-full bg-stone-50 border border-stone-200 rounded-xl p-3 text-stone-400 cursor-not-allowed"
                    value={editingItem.category}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-stone-400 mb-1">Ubicación</label>
                  <input 
                    type="text" 
                    className="w-full border border-stone-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-stone-900/10"
                    value={editingItem.location}
                    onChange={e => setEditingItem({...editingItem, location: e.target.value})}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-stone-400 mb-1">Descripción</label>
                  <textarea 
                    className="w-full border border-stone-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-stone-900/10 h-24"
                    value={editingItem.description}
                    onChange={e => setEditingItem({...editingItem, description: e.target.value})}
                  />
                </div>
                <div className="flex gap-3 pt-4">
                  <button 
                    type="button"
                    onClick={() => setEditingItem(null)}
                    className="flex-1 bg-stone-100 text-stone-600 py-4 rounded-xl font-bold hover:bg-stone-200 transition-colors"
                  >
                    Cancelar
                  </button>
                  <button 
                    type="submit" 
                    className="flex-1 bg-stone-900 text-white py-4 rounded-xl font-bold hover:bg-stone-800 transition-colors"
                  >
                    Guardar Cambios
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
