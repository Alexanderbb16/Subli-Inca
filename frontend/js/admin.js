// =====================================================
// SUBLI-INCA · PANEL DEL TALLER
// =====================================================

const ORDER_STORAGE_KEY = "subli_inca_orders";
const ERP_STORAGE_KEY = "subli_inca_erp";
const SALES_STORAGE_KEY = "subli_inca_sales";
const SETTINGS_STORAGE_KEY = "subli_inca_settings";
const ORDER_STATUSES = ["Pendiente", "Diseño", "Producción", "Terminado", "Entregado", "Cancelado"];
const ESTIMATED_PRODUCTION_COST_RATE = 0.45;
const DEFAULT_INVENTORY = [
    ["polo-blanco", "Polo Blanco Sublimable"],
    ["polo-negro", "Polo Negro Sublimable"],
    ["taza-11oz", "Taza Blanca 11 oz"],
    ["taza-15oz", "Taza Blanca 15 oz"],
    ["polera", "Polera Sublimable"],
    ["tomatodo-600", "Tomatodo 600 ml"],
    ["gorra-trucker", "Gorra Trucker"],
    ["papel-a4", "Hojas de Papel Sublimación A4"],
    ["termo", "Termo Sublimable"],
    ["llavero", "Llavero Sublimable"],
    ["pijama", "Pijama Sublimable"],
    ["base-personalizada", "Otro insumo base"]
].map(([id, name]) => ({ id, name, stock: 0, minimum: 5, isDefault: true }));
const DEFAULT_SETTINGS = {
    businessName: "SUBLI-INCA",
    legalId: "",
    whatsapp: "51912689377",
    receiptMessage: "Gracias por elegir SUBLI-INCA.",
    lowStockThreshold: 5
};
const CURRENCY_FORMATTER = new Intl.NumberFormat("es-PE", {
    style: "currency",
    currency: "PEN",
    minimumFractionDigits: 2
});
const DATE_FORMATTER = new Intl.DateTimeFormat("es-PE", {
    dateStyle: "medium",
    timeStyle: "short"
});
const ADMIN_API_BASE = window.SubliAuth.apiBase;
const initialERPData = readERPData();

const state = {
    view: "dashboard",
    products: [],
    orders: initialERPData.orders,
    inventory: initialERPData.inventory,
    productRecipes: initialERPData.productRecipes,
    designs: initialERPData.designs,
    expenses: initialERPData.expenses,
    movements: initialERPData.movements,
    settings: readSettings(),
    range: 30,
    search: "",
    productSearch: "",
    productCategory: "Todos",
    orderStatus: "all",
    clientFilter: "all",
    apiStatus: "loading",
    lastFocusedElement: null,
    orderMode: "order",
    editingOrderId: null
};
state.inventory = state.inventory.map(item => item.isDefault
    ? { ...item, minimum: state.settings.lowStockThreshold }
    : item);
removeCancelledLegacySales(state.orders);

const productContainer = document.getElementById("admin-productos-container");
const orderList = document.getElementById("orders-list");
const recentOrdersList = document.getElementById("recent-orders-list");
const personalizationList = document.getElementById("personalizations-list");
const clientsList = document.getElementById("clients-list");
const productModal = document.getElementById("product-modal");
const orderModal = document.getElementById("order-modal");
const inventoryModal = document.getElementById("inventory-modal");
const paymentModal = document.getElementById("payment-modal");
const designModal = document.getElementById("design-modal");
const designPreviewModal = document.getElementById("design-preview-modal");
const referenceImageModal = document.getElementById("reference-image-modal");
const expenseModal = document.getElementById("expense-modal");
const costModal = document.getElementById("cost-modal");
const productForm = document.getElementById("form-producto");
const manualOrderForm = document.getElementById("form-manual-order");
const inventoryForm = document.getElementById("inventory-form");
const paymentForm = document.getElementById("payment-form");
const designForm = document.getElementById("design-form");
const expenseForm = document.getElementById("expense-form");
const costForm = document.getElementById("cost-form");
const productSubmit = document.getElementById("product-submit");
const productFormMessage = document.getElementById("product-form-message");
const orderFormMessage = document.getElementById("order-form-message");
const globalSearch = document.getElementById("admin-global-search");
const apiConnectionStatus = document.getElementById("api-connection-status");

function fetchAdmin(path, options = {}) {
    return window.subliAdminSessionReady.then(isAuthenticated => {
        if (!isAuthenticated) {
            throw new Error("La sesión administrativa no está activa.");
        }
        return window.SubliAuth.request(path, options);
    });
}

function formatCurrency(value) {
    const amount = Number(value);
    return CURRENCY_FORMATTER.format(Number.isFinite(amount) ? amount : 0);
}

function getEstimatedProductionCost(total) {
    const amount = Number(total);
    return Number.isFinite(amount) && amount > 0
        ? Number((amount * ESTIMATED_PRODUCTION_COST_RATE).toFixed(2))
        : 0;
}

function updateOrderFinancialPreview() {
    const total = Number(document.getElementById("order-total").value);
    const totalAmount = Number.isFinite(total) && total > 0 ? total : 0;
    const costInput = document.getElementById("order-production-cost");
    const estimate = getEstimatedProductionCost(totalAmount);
    costInput.placeholder = `Estimado automático: ${formatCurrency(estimate)} (45%)`;
    const enteredCost = costInput.value.trim();
    const productionCost = enteredCost === "" ? estimate : Number(enteredCost);
    const safeCost = Number.isFinite(productionCost) && productionCost >= 0 ? productionCost : estimate;
    const preview = document.getElementById("order-profit-preview");
    preview.textContent = `Ganancia estimada: ${formatCurrency(totalAmount - safeCost)}`
        + (safeCost > totalAmount ? " · El costo supera el precio total." : "");
}

function normalizeText(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim()
        .toLowerCase();
}

function readLegacyOrders() {
    try {
        const raw = localStorage.getItem(ORDER_STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) {
            console.warn("El almacenamiento local de pedidos no tiene formato de lista.");
            return [];
        }
        return parsed.map(normalizeOrder).filter(Boolean);
    } catch (error) {
        console.warn("No se pudieron leer los pedidos locales.", error);
        return [];
    }
}

function readERPData() {
    try {
        const raw = localStorage.getItem(ERP_STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            return {
                orders: Array.isArray(parsed.orders) ? parsed.orders.map(normalizeOrder).filter(Boolean) : [],
                inventory: normalizeInventory(parsed.inventory),
                productRecipes: parsed.productRecipes && typeof parsed.productRecipes === "object" ? parsed.productRecipes : {},
                designs: Array.isArray(parsed.designs) ? parsed.designs : [],
                expenses: Array.isArray(parsed.expenses) ? parsed.expenses.map(normalizeExpense).filter(Boolean) : [],
                movements: Array.isArray(parsed.movements) ? parsed.movements.map(normalizeMovement).filter(Boolean) : []
            };
        }
    } catch (error) {
        console.warn("No se pudo leer el almacenamiento ERP; se conservarán los pedidos heredados.", error);
    }
    return {
        orders: readLegacyOrders(),
        inventory: DEFAULT_INVENTORY.map(item => ({ ...item })),
        productRecipes: {},
        designs: [],
        expenses: [],
        movements: []
    };
}

function normalizeInventory(items) {
    const saved = Array.isArray(items) ? items : [];
    const knownIds = new Set(saved.map(item => String(item?.id || "")));
    return [
        ...saved.filter(item => item && typeof item === "object").map(item => ({
            id: String(item.id || createOrderId()),
            name: String(item.name || "Insumo"),
            stock: Math.max(0, Number(item.stock) || 0),
            minimum: Math.max(0, Number(item.minimum) || 0),
            isDefault: item.isDefault === true
        })),
        ...DEFAULT_INVENTORY.filter(item => !knownIds.has(item.id)).map(item => ({ ...item }))
    ];
}

function normalizeMovement(raw) {
    if (!raw || typeof raw !== "object") return null;
    const lines = Array.isArray(raw.lines) ? raw.lines.map(line => ({
        inventoryItemId: String(line?.inventoryItemId || ""),
        quantity: Math.max(0, Number(line?.quantity) || 0)
    })).filter(line => line.inventoryItemId && line.quantity > 0) : [];
    const createdAt = new Date(raw.createdAt || raw.fechaCreacion || Date.now());
    return {
        id: String(raw.id || createOrderId()),
        orderId: String(raw.orderId ?? raw.pedidoId ?? ""),
        orderCode: String(raw.orderCode ?? raw.pedidoCodigo ?? ""),
        type: String(raw.type || raw.tipo || "descuento"),
        createdAt: Number.isNaN(createdAt.getTime()) ? new Date().toISOString() : createdAt.toISOString(),
        lines
    };
}

function normalizeExpense(raw) {
    if (!raw || typeof raw !== "object") return null;
    const createdAt = new Date(raw.createdAt || raw.fecha || Date.now());
    return {
        id: String(raw.id || createOrderId()),
        description: String(raw.description || raw.descripcion || "").trim() || "Gasto del taller",
        amount: Math.max(0, Number(raw.amount ?? raw.monto) || 0),
        createdAt: Number.isNaN(createdAt.getTime()) ? new Date().toISOString() : createdAt.toISOString(),
        testData: raw.testData === true || raw.datoPrueba === true
    };
}

function normalizeApiInventoryItem(raw) {
    if (!raw || typeof raw !== "object") return null;
    return {
        id: String(raw.id || ""),
        name: String(raw.nombre || "Insumo"),
        stock: Math.max(0, Number(raw.stock) || 0),
        minimum: Math.max(0, Number(raw.minimo) || 0),
        isDefault: raw.predeterminado === true
    };
}

function toApiInventoryItem(item) {
    return {
        id: String(item.id),
        nombre: String(item.name || "Insumo").trim() || "Insumo",
        stock: Math.max(0, Number(item.stock) || 0),
        minimo: Math.max(0, Number(item.minimum) || 0),
        predeterminado: item.isDefault === true
    };
}

function normalizeApiMovement(raw) {
    if (!raw || typeof raw !== "object") return null;
    let lines = [];
    try {
        const parsed = JSON.parse(raw.lineasJson || "[]");
        if (Array.isArray(parsed)) lines = parsed;
    } catch (error) {
        console.warn(`No se pudieron interpretar las líneas del movimiento ${raw.id}.`, error);
    }
    return normalizeMovement({
        id: raw.id,
        orderId: raw.pedidoId,
        orderCode: raw.pedidoCodigo,
        type: raw.tipo,
        createdAt: raw.fechaCreacion,
        lines
    });
}

function toApiMovement(movement) {
    const normalized = normalizeMovement(movement) || movement;
    return {
        id: String(normalized.id),
        pedidoId: String(normalized.orderId || ""),
        pedidoCodigo: String(normalized.orderCode || ""),
        tipo: String(normalized.type || "descuento"),
        lineasJson: JSON.stringify(Array.isArray(normalized.lines) ? normalized.lines : []),
        fechaCreacion: new Date(normalized.createdAt || Date.now()).toISOString()
    };
}

function normalizeApiExpense(raw) {
    return normalizeExpense(raw);
}

function toApiExpense(expense) {
    const normalized = normalizeExpense(expense) || expense;
    return {
        id: String(normalized.id),
        descripcion: String(normalized.description || "").trim(),
        monto: Math.max(0.01, Number(normalized.amount) || 0.01),
        fecha: new Date(normalized.createdAt || Date.now()).toISOString(),
        datoPrueba: normalized.testData === true
    };
}

function readSettings() {
    try {
        const saved = JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) || "{}");
        return {
            ...DEFAULT_SETTINGS,
            ...(saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {}),
            lowStockThreshold: Math.max(0, Number(saved?.lowStockThreshold ?? DEFAULT_SETTINGS.lowStockThreshold) || 0)
        };
    } catch (error) {
        console.warn("No se pudo leer la configuración del taller.", error);
        return { ...DEFAULT_SETTINGS };
    }
}

function normalizeOrder(raw) {
    if (!raw || typeof raw !== "object") return null;
    const items = Array.isArray(raw.items) ? raw.items : [];
    const normalizedItems = items.map(item => ({
        productId: item?.productId == null ? "" : String(item.productId),
        productName: String(item?.productName || item?.nombre || "Producto personalizado"),
        category: String(item?.category || item?.categoria || ""),
        variant: String(item?.variant || item?.variante || "Estándar"),
        color: String(item?.color || ""),
        printType: String(item?.printType || ""),
        referenceImage: String(item?.referenceImage || item?.imagenReferencia || ""),
        note: String(item?.note || item?.notaPedido || item?.personalizacion || ""),
        designName: String(item?.designName || item?.disenoNombre || ""),
        designId: String(item?.designId || ""),
        quantity: Math.max(1, Number(item?.quantity || item?.cantidad) || 1),
        unitPrice: Math.max(0, Number(item?.unitPrice ?? item?.precio) || 0),
        image: String(item?.image || item?.imagen || ""),
        consumption: Array.isArray(item?.consumption) ? item.consumption.map(line => ({
            inventoryItemId: String(line?.inventoryItemId || ""),
            quantityPerUnit: Math.max(0, Number(line?.quantityPerUnit) || 0)
        })).filter(line => line.inventoryItemId && line.quantityPerUnit > 0) : []
    }));
    const legacyStatuses = {
        "Pendiente Diseño": "Diseño",
        "En Sublimación": "Producción",
        "Enviado": "Entregado",
        "Completado": "Entregado"
    };
    const rawStatus = String(raw.status || "");
    const status = ORDER_STATUSES.includes(rawStatus) ? rawStatus : legacyStatuses[rawStatus] || "Pendiente";
    const createdAt = new Date(raw.createdAt || raw.fecha || Date.now());
    const itemTotal = normalizedItems.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
    const total = Number(raw.total ?? raw.monto);
    const normalizedTotal = Number.isFinite(total) ? Math.max(0, total) : itemTotal;
    const rawProductionCost = Math.max(0, Number(raw.productionCost ?? raw.costoProduccion) || 0);
    const productionCost = raw.testData === true && rawProductionCost > normalizedTotal
        ? getEstimatedProductionCost(normalizedTotal)
        : rawProductionCost;
    const payments = Array.isArray(raw.payments) ? raw.payments.map(payment => ({
        amount: Math.max(0, Number(payment?.amount) || 0),
        method: String(payment?.method || "No especificado"),
        createdAt: String(payment?.createdAt || raw.createdAt || new Date().toISOString())
    })).filter(payment => payment.amount > 0) : [];
    const legacyAdvance = Math.max(0, Number(raw.advancePaid ?? raw.advance) || 0);
    if (!payments.length && legacyAdvance > 0) {
        payments.push({ amount: legacyAdvance, method: "No especificado", createdAt: raw.createdAt || new Date().toISOString() });
    }

    return {
        id: String(raw.id || createOrderId()),
        code: String(raw.code || raw.codigo || createOrderCode()),
        customer: String(raw.customer || raw.cliente || "Cliente sin nombre").trim(),
        phone: String(raw.phone || raw.telefono || "").trim(),
        items: normalizedItems,
        total: normalizedTotal,
        productionCost,
        costRecorded: raw.costRecorded === true || (raw.costRecorded !== false
            && (raw.productionCost !== undefined || raw.costoProduccion !== undefined)),
        payments,
        kind: raw.kind === "sale" ? "sale" : "order",
        status,
        stockDescontado: raw.stockDescontado === true,
        stockRestituido: raw.stockRestituido === true,
        stockConsumption: Array.isArray(raw.stockConsumption) ? raw.stockConsumption.map(line => ({
            inventoryItemId: String(line?.inventoryItemId || ""),
            quantity: Math.max(0, Number(line?.quantity) || 0)
        })).filter(line => line.inventoryItemId && line.quantity > 0) : [],
        createdAt: Number.isNaN(createdAt.getTime()) ? new Date().toISOString() : createdAt.toISOString(),
        recognizedAt: String(raw.recognizedAt || ""),
        source: String(raw.source || raw.origen || "Registro manual"),
        testData: raw.testData === true
    };
}

function normalizeApiOrder(raw) {
    let details = {};
    try {
        details = JSON.parse(raw.itemsJson || "{}");
    } catch (error) {
        console.warn(`No se pudo interpretar el detalle del pedido ${raw.codigo}.`, error);
    }
    if (!details || typeof details !== "object") details = {};
    const items = Array.isArray(details) ? details : Array.isArray(details.items) ? details.items : [];
    if (items.length && raw.imagenReferencia && !items.some(item => item.referenceImage)) {
        items[0] = { ...items[0], referenceImage: raw.imagenReferencia };
    }
    return normalizeOrder({
        ...details,
        id: String(raw.id),
        code: raw.codigo,
        customer: raw.clienteNombre,
        phone: raw.clienteTelefono,
        items,
        total: raw.total,
        productionCost: raw.costoProduccion,
        advancePaid: raw.adelanto,
        status: raw.estado,
        stockDescontado: raw.stockDescontado,
        createdAt: raw.fechaCreacion
    });
}

function toApiOrder(order) {
    const adelanto = order.payments.reduce((sum, payment) => sum + payment.amount, 0);
    return {
        ...(String(order.id).match(/^\d+$/) ? { id: Number(order.id) } : {}),
        codigo: order.code,
        clienteNombre: order.customer,
        clienteTelefono: order.phone,
        itemsJson: JSON.stringify({
            items: order.items,
            payments: order.payments,
            kind: order.kind,
            stockRestituido: order.stockRestituido,
            stockConsumption: order.stockConsumption,
            recognizedAt: order.recognizedAt,
            source: order.source,
            costRecorded: order.costRecorded
        }),
        imagenReferencia: order.items.find(item => item.referenceImage)?.referenceImage || "",
        total: order.total,
        costoProduccion: order.productionCost,
        adelanto,
        estado: order.status,
        stockDescontado: order.stockDescontado
    };
}

async function loadOrders() {
    try {
        const response = await fetchAdmin("/api/pedidos");
        if (!response.ok) throw new Error(`El backend respondió (${response.status}) al consultar pedidos.`);
        const records = await response.json();
        if (!Array.isArray(records)) throw new TypeError("La API de pedidos devolvió un formato inesperado.");
        const serverOrders = records.map(normalizeApiOrder).filter(Boolean);
        const serverCodes = new Set(serverOrders.map(order => order.code));
        const localOrders = state.orders.filter(order => !serverCodes.has(order.code));
        const mergedOrders = [...serverOrders, ...localOrders];
        if (!persistERPData({ orders: mergedOrders })) {
            state.orders = mergedOrders.map(normalizeOrder).filter(Boolean);
            removeCancelledLegacySales(state.orders);
            renderAllViews();
        }
    } catch (error) {
        console.error("No se pudieron cargar los pedidos de Spring Boot; se conservarán los registros locales.", error);
    }
}

async function saveOrderToServer(order) {
    const existingServerOrder = /^\d+$/.test(String(order.id));
    const path = existingServerOrder ? `/api/pedidos/${order.id}` : "/api/pedidos";
    const response = await fetchAdmin(path, {
        method: existingServerOrder ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(toApiOrder(order))
    });
    if (!response.ok) throw new Error(`El backend respondió (${response.status}) al guardar el pedido.`);
    const savedOrder = normalizeApiOrder(await response.json());
    const nextOrders = state.orders.filter(item => item.id !== order.id && item.code !== savedOrder.code);
    const updatedOrders = [savedOrder, ...nextOrders];
    if (!persistERPData({ orders: updatedOrders })) {
        state.orders = updatedOrders;
        removeCancelledLegacySales(state.orders);
        renderAllViews();
    }
    return savedOrder;
}

function syncOrderToServer(order) {
    return saveOrderToServer(order).catch(error => {
        console.error(`No se pudo sincronizar el pedido ${order.code} con MySQL.`, error);
        alert(`No se pudo sincronizar el pedido #${order.code} con MySQL. El cambio puede estar solo en esta sesión; verifica la conexión y vuelve a intentarlo.`);
        return null;
    });
}

async function syncInventoryItemsToServer(items, { silent = false } = {}) {
    if (!Array.isArray(items) || !items.length) return [];
    try {
        const response = await fetchAdmin("/api/inventario/sincronizar", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(items.map(toApiInventoryItem))
        });
        if (!response.ok) throw new Error(`El backend respondió (${response.status}) al sincronizar inventario.`);
        const records = await response.json();
        return Array.isArray(records) ? records.map(normalizeApiInventoryItem).filter(Boolean) : [];
    } catch (error) {
        console.error("No se pudo sincronizar el inventario con MySQL.", error);
        if (!silent) {
            alert("No se pudo sincronizar el inventario con MySQL. El cambio quedó guardado en este navegador; verifica la conexión.");
        }
        return null;
    }
}

async function saveInventoryItemToServer(item) {
    try {
        const response = await fetchAdmin(`/api/inventario/${encodeURIComponent(item.id)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(toApiInventoryItem(item))
        });
        if (!response.ok) throw new Error(`El backend respondió (${response.status}) al guardar el insumo.`);
        return normalizeApiInventoryItem(await response.json());
    } catch (error) {
        console.error(`No se pudo guardar el insumo ${item.id} en MySQL.`, error);
        alert(`No se pudo sincronizar el insumo "${item.name}" con MySQL. El cambio quedó guardado en este navegador.`);
        return null;
    }
}

async function loadInventory() {
    try {
        const response = await fetchAdmin("/api/inventario");
        if (!response.ok) throw new Error(`El backend respondió (${response.status}) al consultar inventario.`);
        const records = await response.json();
        if (!Array.isArray(records)) throw new TypeError("La API de inventario devolvió un formato inesperado.");
        if (!records.length) {
            const initialItems = normalizeInventory(state.inventory).map(item =>
                item.isDefault ? { ...item, minimum: state.settings.lowStockThreshold } : item
            );
            const seeded = await syncInventoryItemsToServer(initialItems, { silent: true });
            if (seeded?.length) {
                persistERPData({ inventory: seeded });
            }
            return;
        }
        const serverItems = records.map(normalizeApiInventoryItem).filter(Boolean);
        const serverIds = new Set(serverItems.map(item => item.id));
        const missingDefaults = DEFAULT_INVENTORY
            .filter(item => !serverIds.has(item.id))
            .map(item => ({ ...item, minimum: state.settings.lowStockThreshold }));
        if (missingDefaults.length) {
            const synced = await syncInventoryItemsToServer(missingDefaults, { silent: true });
            if (synced?.length) {
                persistERPData({ inventory: synced });
                return;
            }
        }
        if (!persistERPData({ inventory: serverItems })) {
            state.inventory = normalizeInventory(serverItems);
            renderAllViews();
        }
    } catch (error) {
        console.error("No se pudo cargar el inventario de Spring Boot; se conservarán los registros locales.", error);
    }
}

async function syncMovementsToServer(movements, { silent = false } = {}) {
    if (!Array.isArray(movements) || !movements.length) return [];
    try {
        const response = await fetchAdmin("/api/movimientos/lote", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(movements.map(toApiMovement))
        });
        if (!response.ok) throw new Error(`El backend respondió (${response.status}) al registrar movimientos.`);
        const records = await response.json();
        return Array.isArray(records) ? records.map(normalizeApiMovement).filter(Boolean) : [];
    } catch (error) {
        console.error("No se pudieron sincronizar los movimientos de inventario con MySQL.", error);
        if (!silent) {
            alert("No se pudieron sincronizar los movimientos de inventario con MySQL.");
        }
        return null;
    }
}

async function loadMovements() {
    try {
        const response = await fetchAdmin("/api/movimientos");
        if (!response.ok) throw new Error(`El backend respondió (${response.status}) al consultar movimientos.`);
        const records = await response.json();
        if (!Array.isArray(records)) throw new TypeError("La API de movimientos devolvió un formato inesperado.");
        if (!records.length && state.movements.length) {
            const seeded = await syncMovementsToServer(state.movements, { silent: true });
            if (seeded) persistERPData({ movements: seeded });
            return;
        }
        const serverMovements = records.map(normalizeApiMovement).filter(Boolean);
        if (!persistERPData({ movements: serverMovements })) {
            state.movements = serverMovements;
            renderAllViews();
        }
    } catch (error) {
        console.error("No se pudieron cargar los movimientos de Spring Boot; se conservarán los registros locales.", error);
    }
}

async function syncInventoryAndNewMovements(prevInventory, nextInventory, prevMovements, nextMovements, options = {}) {
    const prevById = new Map((prevInventory || []).map(item => [item.id, item]));
    const changedInventory = (nextInventory || []).filter(item => {
        const prev = prevById.get(item.id);
        return !prev
            || prev.stock !== item.stock
            || prev.minimum !== item.minimum
            || prev.name !== item.name
            || prev.isDefault !== item.isDefault;
    });
    const prevMovementIds = new Set((prevMovements || []).map(item => item.id));
    const newMovements = (nextMovements || []).filter(item => !prevMovementIds.has(item.id));
    await Promise.all([
        changedInventory.length ? syncInventoryItemsToServer(changedInventory, options) : Promise.resolve(),
        newMovements.length ? syncMovementsToServer(newMovements, options) : Promise.resolve()
    ]);
}

async function saveExpenseToServer(expense) {
    try {
        const response = await fetchAdmin("/api/gastos", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(toApiExpense(expense))
        });
        if (!response.ok) throw new Error(`El backend respondió (${response.status}) al guardar el gasto.`);
        return normalizeApiExpense(await response.json());
    } catch (error) {
        console.error("No se pudo sincronizar el gasto con MySQL.", error);
        alert("No se pudo sincronizar el gasto con MySQL. El cambio quedó guardado en este navegador.");
        return null;
    }
}

async function syncExpensesBatchToServer(expenses, { silent = false } = {}) {
    if (!Array.isArray(expenses) || !expenses.length) return [];
    try {
        const response = await fetchAdmin("/api/gastos/lote", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(expenses.map(toApiExpense))
        });
        if (!response.ok) throw new Error(`El backend respondió (${response.status}) al sincronizar gastos.`);
        const records = await response.json();
        return Array.isArray(records) ? records.map(normalizeApiExpense).filter(Boolean) : [];
    } catch (error) {
        console.error("No se pudieron sincronizar los gastos con MySQL.", error);
        if (!silent) {
            alert("No se pudieron sincronizar los gastos con MySQL.");
        }
        return null;
    }
}

async function deleteExpenseFromServer(id, { silent = false } = {}) {
    try {
        const response = await fetchAdmin(`/api/gastos/${encodeURIComponent(id)}`, {
            method: "DELETE"
        });
        if (response.status === 404) return true;
        if (!response.ok) throw new Error(`El backend respondió (${response.status}) al eliminar el gasto.`);
        return true;
    } catch (error) {
        console.error(`No se pudo eliminar el gasto ${id} en MySQL.`, error);
        if (!silent) {
            alert("No se pudo eliminar el gasto en MySQL. Verifica la conexión y vuelve a intentarlo.");
        }
        return false;
    }
}

async function loadExpenses() {
    try {
        const response = await fetchAdmin("/api/gastos");
        if (!response.ok) throw new Error(`El backend respondió (${response.status}) al consultar gastos.`);
        const records = await response.json();
        if (!Array.isArray(records)) throw new TypeError("La API de gastos devolvió un formato inesperado.");
        if (!records.length && state.expenses.length) {
            const seeded = await syncExpensesBatchToServer(state.expenses, { silent: true });
            if (seeded) persistERPData({ expenses: seeded });
            return;
        }
        const serverExpenses = records.map(normalizeApiExpense).filter(Boolean);
        if (!persistERPData({ expenses: serverExpenses })) {
            state.expenses = serverExpenses;
            renderAllViews();
        }
    } catch (error) {
        console.error("No se pudieron cargar los gastos de Spring Boot; se conservarán los registros locales.", error);
    }
}

function createOrderId() {
    return `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function createOrderCode() {
    return `PED-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
}

function persistERPData(nextData) {
    const snapshot = {
        orders: nextData.orders || state.orders,
        inventory: nextData.inventory || state.inventory,
        productRecipes: nextData.productRecipes || state.productRecipes,
        designs: nextData.designs || state.designs,
        expenses: nextData.expenses || state.expenses,
        movements: nextData.movements || state.movements
    };
    const locallyOwnedOrders = snapshot.orders.filter(order => !/^\d+$/.test(String(order.id)));
    const localSnapshot = { ...snapshot, orders: locallyOwnedOrders };
    try {
        localStorage.setItem(ERP_STORAGE_KEY, JSON.stringify(localSnapshot));
    } catch (error) {
        console.error("No se pudieron guardar los datos ERP locales.", error);
        alert("No se pudieron guardar los cambios del taller en este navegador. Revisa el almacenamiento disponible.");
        return false;
    }
    state.orders = snapshot.orders.map(normalizeOrder).filter(Boolean);
    removeCancelledLegacySales(state.orders);
    state.inventory = normalizeInventory(snapshot.inventory);
    state.productRecipes = snapshot.productRecipes;
    state.designs = snapshot.designs;
    state.expenses = (Array.isArray(snapshot.expenses) ? snapshot.expenses : []).map(normalizeExpense).filter(Boolean);
    state.movements = (Array.isArray(snapshot.movements) ? snapshot.movements : []).map(normalizeMovement).filter(Boolean);
    try {
        localStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify(locallyOwnedOrders));
    } catch (compatibilityError) {
        console.warn("Los datos ERP se guardaron, pero no se pudo actualizar la copia heredada de pedidos.", compatibilityError);
    }
    renderAllViews();
    return true;
}

function persistOrders(nextOrders) {
    return persistERPData({ orders: nextOrders });
}

function getPaidAmount(order) {
    return order.payments.reduce((sum, payment) => sum + payment.amount, 0);
}

function getReceivable(order) {
    return Math.max(0, order.total - getPaidAmount(order));
}

function isCancelled(order) {
    return order.status === "Cancelado";
}

function removeCancelledLegacySales(orders = state.orders) {
    let raw;
    try {
        raw = localStorage.getItem(SALES_STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        const records = Array.isArray(parsed) ? parsed : parsed?.sales;
        if (!Array.isArray(records)) return;

        const cancelledOrders = orders.filter(isCancelled);
        if (!cancelledOrders.length) return;
        const cancelledIds = new Set(cancelledOrders.map(order => String(order.id)));
        const cancelledCodes = new Set(cancelledOrders.map(order => String(order.code)));
        const isLinkedToCancelledOrder = sale => {
            if (!sale || typeof sale !== "object") return false;
            const linkedOrder = sale.order || sale.pedido || {};
            const ids = [sale.orderId, sale.pedidoId, linkedOrder.id, sale.id]
                .filter(value => value != null)
                .map(String);
            const codes = [sale.orderCode, sale.pedidoCodigo, sale.code, sale.codigo, linkedOrder.code, linkedOrder.codigo]
                .filter(value => value != null)
                .map(String);
            return ids.some(id => cancelledIds.has(id)) || codes.some(code => cancelledCodes.has(code));
        };
        const filtered = records.filter(sale => !isLinkedToCancelledOrder(sale));
        if (filtered.length === records.length) return;
        localStorage.setItem(SALES_STORAGE_KEY, JSON.stringify(
            Array.isArray(parsed) ? filtered : { ...parsed, sales: filtered }
        ));
    } catch (error) {
        console.warn("No se pudieron depurar las ventas heredadas de pedidos cancelados.", error);
    }
}

function getRecognizedRevenue(order) {
    return isFinanciallyRecognized(order) ? order.total : 0;
}

function isFinanciallyRecognized(order) {
    return !isCancelled(order)
        && (order.kind === "sale" || order.status === "Entregado" || getPaidAmount(order) > 0);
}

function getFinancialOrders(orders = state.orders) {
    return orders.filter(isFinanciallyRecognized);
}

function getFinancialDate(order) {
    const recognizedDate = new Date(order.recognizedAt);
    if (order.recognizedAt && !Number.isNaN(recognizedDate.getTime())) return recognizedDate;
    const paymentDates = order.payments
        .map(payment => new Date(payment.createdAt))
        .filter(date => !Number.isNaN(date.getTime()))
        .sort((a, b) => a - b);
    return paymentDates[0] || new Date(order.createdAt);
}

function getFinancialOrdersInRange(days = state.range) {
    return getFinancialOrders().filter(order => isDateInRange(getFinancialDate(order), days));
}

function getFinancialTotals(orders = state.orders, expenses = state.expenses, recognizedOrders = getFinancialOrders(orders)) {
    const activeOrders = orders.filter(order => !isCancelled(order));
    const financialOrders = recognizedOrders.filter(order => !isCancelled(order));
    const revenue = financialOrders.reduce((sum, order) => sum + getRecognizedRevenue(order), 0);
    const costedOrders = financialOrders.filter(order => order.costRecorded);
    const costs = costedOrders.reduce((sum, order) => sum + order.productionCost, 0);
    const expenseTotal = expenses.reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0);
    const paid = financialOrders.reduce((sum, order) => sum + getPaidAmount(order), 0);
    const receivableOrders = [...new Map([...activeOrders, ...financialOrders].map(order => [order.id, order])).values()];
    const receivable = receivableOrders.reduce((sum, order) => sum + getReceivable(order), 0);
    const profit = financialOrders.length === 0
        ? 0
        : costedOrders.length === financialOrders.length
            ? revenue - costs - expenseTotal
            : null;
    return {
        revenue,
        costs,
        expenses: expenseTotal,
        profit,
        paid,
        receivable,
        missingCosts: financialOrders.length - costedOrders.length,
        financialOrders
    };
}
function getProductImageUrl(image) {
    const value = String(image || "").trim();
    if (!value) return "assets/studio/regalo.svg";
    if (/^(https?:|data:image\/)/i.test(value)) return value;
    const path = value.replace(/\\/g, "/").replace(/^\/+/, "");
    if (/^uploads?\//i.test(path)) return new URL(path, `${ADMIN_API_BASE}/`).href;
    return path.startsWith("assets/") ? path : `assets/${path}`;
}

function setImage(imageElement, source, alt) {
    imageElement.src = getProductImageUrl(source);
    imageElement.alt = alt;
    imageElement.loading = "lazy";
    imageElement.decoding = "async";
    imageElement.addEventListener("error", () => {
        imageElement.onerror = null;
        imageElement.src = "assets/studio/regalo.svg";
    }, { once: true });
}

function formatDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Fecha no disponible" : DATE_FORMATTER.format(date);
}

function getOrderDateKey(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function isCustomizedOrder(order) {
    return order.items.some(item => item.note.trim() || item.designName.trim());
}

function getPendingOrders() {
    return state.orders.filter(order => !["Entregado", "Cancelado"].includes(order.status));
}

function getOrdersInRange(days = state.range) {
    return state.orders.filter(order => isDateInRange(order.createdAt, days));
}

function isDateInRange(value, days) {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (days - 1));
    const end = new Date();
    const date = value instanceof Date ? value : new Date(value);
    return !Number.isNaN(date.getTime()) && date >= start && date <= end;
}

function getExpensesInRange(days = state.range) {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (days - 1));
    const end = new Date();
    return state.expenses.filter(expense => {
        const date = new Date(expense.createdAt);
        return date >= start && date <= end;
    });
}

function matchesSearch(values, query = state.search) {
    if (!query) return true;
    const haystack = normalizeText(values.join(" "));
    return haystack.includes(normalizeText(query));
}

function orderSearchValues(order) {
    return [
        order.code,
        order.customer,
        order.phone,
        order.status,
        ...order.items.flatMap(item => [item.productName, item.variant, item.color, item.printType, item.note, item.designName])
    ];
}

function updateConnectionStatus(status, message) {
    state.apiStatus = status;
    apiConnectionStatus.className = `connection-status is-${status}`;
    apiConnectionStatus.replaceChildren();
    const dot = document.createElement("span");
    dot.className = "connection-dot";
    const label = document.createElement("span");
    label.textContent = message;
    apiConnectionStatus.append(dot, label);
    const sidebarLabel = document.getElementById("sidebar-api-label");
    if (sidebarLabel) sidebarLabel.textContent = status === "online" ? "Spring Boot en línea" : status === "offline" ? "Spring Boot desconectado" : "Conectando con Spring Boot";
}

async function loadProducts() {
    updateConnectionStatus("loading", "Conectando con el backend...");
    try {
        const response = await fetchAdmin("/api/productos/admin");
        if (!response.ok) throw new Error(`El backend respondió (${response.status}) al consultar productos.`);
        const products = await response.json();
        if (!Array.isArray(products)) throw new TypeError("La API de productos devolvió un formato inesperado.");
        state.products = products;
        updateConnectionStatus("online", "Sistema en línea · API Spring Boot conectada");
    } catch (error) {
        updateConnectionStatus("offline", "API de productos sin conexión");
        console.error("No se pudo cargar el catálogo administrativo.", error);
    }
    await loadOrders();
    await Promise.all([loadInventory(), loadMovements(), loadExpenses()]);
    await restoreCancelledOrderStock(true);
    renderAllViews();
    populateManualOrderProducts();
    populateInventorySelectors();
    populateProductCategoryFilter();
}

function setActiveView(viewName) {
    const allowedViews = new Set(["dashboard", "sales", "orders", "products", "designs", "clients", "inventory", "reports", "settings"]);
    state.view = allowedViews.has(viewName) ? viewName : "dashboard";

    document.querySelectorAll(".view-panel").forEach(panel => {
        const active = panel.dataset.view === state.view;
        panel.classList.toggle("is-active", active);
        panel.hidden = !active;
    });
    document.querySelectorAll(".sidebar-link[data-view-target]").forEach(link => {
        link.classList.toggle("is-active", link.dataset.viewTarget === state.view);
    });
    closeMobileNavigation();
    renderActiveView();
}

function renderAllViews() {
    updatePendingIndicators();
    renderDashboard();
    renderSales();
    renderOrders();
    renderDesigns();
    renderClients();
    renderInventory();
    renderReports();
    renderSettings();
    renderProducts();
}

function renderActiveView() {
    if (state.view === "dashboard") renderDashboard();
    else if (state.view === "sales") renderSales();
    else if (state.view === "orders") renderOrders();
    else if (state.view === "products") renderProducts();
    else if (state.view === "designs") renderDesigns();
    else if (state.view === "clients") renderClients();
    else if (state.view === "inventory") renderInventory();
    else if (state.view === "reports") renderReports();
    else if (state.view === "settings") renderSettings();
}

function updatePendingIndicators() {
    const count = getPendingOrders().length;
    document.getElementById("pending-orders-badge").textContent = String(count);
    const lowStock = state.inventory.filter(item => item.stock <= item.minimum).length;
    document.getElementById("low-stock-badge").textContent = String(lowStock);
    document.getElementById("notification-count").textContent = String(count + lowStock);
    document.getElementById("orders-result-count").textContent = `${state.orders.length} ${state.orders.length === 1 ? "pedido" : "pedidos"}`;
}

function renderDashboard() {
    const rangeOrders = getOrdersInRange();
    const financialOrders = getFinancialOrdersInRange();
    const totals = getFinancialTotals(rangeOrders, getExpensesInRange(), financialOrders);
    const rangedFinancialOrders = totals.financialOrders;
    const activeClients = new Set(rangedFinancialOrders.map(order => order.phone.replace(/\D/g, "") || normalizeText(order.customer)));

    document.getElementById("kpi-revenue").textContent = formatCurrency(totals.revenue);
    document.getElementById("kpi-orders").textContent = String(rangedFinancialOrders.length);
    document.getElementById("kpi-active-clients").textContent = String(activeClients.size);
    document.getElementById("kpi-net-profit").textContent = totals.profit === null ? "Pendiente" : formatCurrency(totals.profit);
    document.getElementById("kpi-receivable").textContent =
        `Por cobrar: ${formatCurrency(totals.receivable)} · ${totals.missingCosts} costos pendientes`;
    document.getElementById("sales-total").textContent = formatCurrency(totals.revenue);

    renderSalesChart(rangeOrders, rangedFinancialOrders, state.range);
    renderKpiSparklines(state.range);
    renderRecentOrders();
    renderTopProducts();
    renderInventorySummary();
}

function renderRecentOrders() {
    recentOrdersList.replaceChildren();
    const orders = [...state.orders]
        .filter(order => matchesSearch(orderSearchValues(order)))
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 5);

    if (!orders.length) {
        recentOrdersList.appendChild(createEmptyState(
            state.orders.length ? "No encontramos coincidencias" : "Todavía no hay pedidos",
            state.orders.length ? "Prueba con otro término de búsqueda." : "Registra el pedido recibido por WhatsApp para ver aquí la actividad del taller.",
            !state.orders.length,
            "Registrar pedido manual"
        ));
        return;
    }
    orders.forEach(order => recentOrdersList.appendChild(createRecentOrder(order)));
}

function renderSalesChart(rangeOrders, financialOrders, days) {
    const chart = document.getElementById("sales-chart");
    const emptyState = document.getElementById("sales-empty");
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (days - 1));
    const dateKeys = [];
    for (let index = 0; index < days; index++) {
        const date = new Date(start);
        date.setDate(start.getDate() + index);
        dateKeys.push(getOrderDateKey(date));
    }

    const totals = new Map(dateKeys.map(key => [key, 0]));
    const orderCounts = new Map(dateKeys.map(key => [key, 0]));
    financialOrders.forEach(order => {
        if (isCancelled(order)) return;
        const key = getOrderDateKey(getFinancialDate(order));
        if (totals.has(key)) {
            totals.set(key, totals.get(key) + getRecognizedRevenue(order));
            orderCounts.set(key, orderCounts.get(key) + 1);
        }
    });
    const values = dateKeys.map(key => totals.get(key) || 0);
    const counts = dateKeys.map(key => orderCounts.get(key) || 0);
    const maxValue = Math.max(0, ...values);
    const plotMaxValue = maxValue || 1;
    const maxOrders = Math.max(1, ...counts);
    const left = 44;
    const right = 706;
    const top = 14;
    const bottom = 194;
    const points = values.map((value, index) => {
        const x = left + (values.length < 2 ? 0 : (index / (values.length - 1)) * (right - left));
        const y = bottom - (value / plotMaxValue) * (bottom - top);
        return [x, y];
    });
    const orderPoints = counts.map((value, index) => {
        const x = left + (counts.length < 2 ? 0 : (index / (counts.length - 1)) * (right - left));
        return [x, bottom - (value / maxOrders) * (bottom - top)];
    });
    const linePath = points.map(([x, y], index) => `${index ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
    const orderLinePath = orderPoints.map(([x, y], index) => `${index ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
    const areaPath = `${linePath} L${right},${bottom} L${left},${bottom} Z`;
    const namespace = "http://www.w3.org/2000/svg";
    chart.replaceChildren();

    for (let index = 0; index < 4; index++) {
        const y = top + index * ((bottom - top) / 3);
        const line = document.createElementNS(namespace, "line");
        line.setAttribute("x1", String(left));
        line.setAttribute("x2", String(right));
        line.setAttribute("y1", String(y));
        line.setAttribute("y2", String(y));
        line.setAttribute("stroke", "#ffffff12");
        line.setAttribute("stroke-dasharray", "3 5");
        chart.appendChild(line);

        const label = document.createElementNS(namespace, "text");
        label.setAttribute("x", "0");
        label.setAttribute("y", String(y + 3));
        label.setAttribute("fill", "#777982");
        label.setAttribute("font-size", "8");
        label.textContent = formatCurrency(maxValue * (1 - index / 3)).replace("PEN", "").trim();
        chart.appendChild(label);
    }

    const defs = document.createElementNS(namespace, "defs");
    const gradient = document.createElementNS(namespace, "linearGradient");
    gradient.setAttribute("id", "sales-area-gradient");
    gradient.setAttribute("x1", "0");
    gradient.setAttribute("x2", "0");
    gradient.setAttribute("y1", "0");
    gradient.setAttribute("y2", "1");
    [
        ["0%", "#7c3aed", "0.32"],
        ["100%", "#7c3aed", "0.01"]
    ].forEach(([offset, color, opacity]) => {
        const stop = document.createElementNS(namespace, "stop");
        stop.setAttribute("offset", offset);
        stop.setAttribute("stop-color", color);
        stop.setAttribute("stop-opacity", opacity);
        gradient.appendChild(stop);
    });
    defs.appendChild(gradient);
    chart.appendChild(defs);

    const area = document.createElementNS(namespace, "path");
    area.setAttribute("d", areaPath);
    area.setAttribute("fill", "url(#sales-area-gradient)");
    chart.appendChild(area);

    const line = document.createElementNS(namespace, "path");
    line.setAttribute("d", linePath);
    line.setAttribute("fill", "none");
    line.setAttribute("class", "sales-chart-glow");
    line.setAttribute("stroke", "#a855f7");
    line.setAttribute("stroke-width", "3");
    line.setAttribute("stroke-linecap", "round");
    line.setAttribute("stroke-linejoin", "round");
    chart.appendChild(line);

    const orderLine = document.createElementNS(namespace, "path");
    orderLine.setAttribute("d", orderLinePath);
    orderLine.setAttribute("fill", "none");
    orderLine.setAttribute("stroke", "#38bdf8");
    orderLine.setAttribute("stroke-width", "2");
    orderLine.setAttribute("stroke-dasharray", "5 4");
    orderLine.setAttribute("stroke-linecap", "round");
    chart.appendChild(orderLine);

    points.forEach(([x, y], index) => {
        if (days > 14 && index % Math.ceil(days / 7) !== 0 && index !== points.length - 1) return;
        const halo = document.createElementNS(namespace, "circle");
        halo.setAttribute("cx", String(x));
        halo.setAttribute("cy", String(y));
        halo.setAttribute("r", "8");
        halo.setAttribute("fill", "#a855f7");
        halo.setAttribute("opacity", "0.16");
        chart.appendChild(halo);

        const point = document.createElementNS(namespace, "circle");
        point.setAttribute("cx", String(x));
        point.setAttribute("cy", String(y));
        point.setAttribute("r", "3.5");
        point.setAttribute("fill", "#e9d5ff");
        point.setAttribute("stroke", "#0b0b12");
        point.setAttribute("stroke-width", "2");
        chart.appendChild(point);
    });
    orderPoints.forEach(([x, y], index) => {
        if (days > 14 && index % Math.ceil(days / 7) !== 0 && index !== orderPoints.length - 1) return;
        const point = document.createElementNS(namespace, "circle");
        point.setAttribute("cx", String(x));
        point.setAttribute("cy", String(y));
        point.setAttribute("r", "2.5");
        point.setAttribute("fill", "#7dd3fc");
        point.setAttribute("stroke", "#0b0b12");
        point.setAttribute("stroke-width", "1.5");
        chart.appendChild(point);
    });

    const labels = [
        [left, dateKeys[0]],
        [(left + right) / 2, dateKeys[Math.floor((days - 1) / 2)]],
        [right, dateKeys[days - 1]]
    ];
    labels.forEach(([x, key], index) => {
        const label = document.createElementNS(namespace, "text");
        label.setAttribute("x", String(x));
        label.setAttribute("y", "228");
        label.setAttribute("fill", "#858791");
        label.setAttribute("font-size", "8");
        label.setAttribute("text-anchor", index === 0 ? "start" : index === 2 ? "end" : "middle");
        const date = new Date(`${key}T12:00:00`);
        label.textContent = date.toLocaleDateString("es-PE", { day: "numeric", month: "short" });
        chart.appendChild(label);
    });

    emptyState.hidden = financialOrders.length > 0;
    const emptyTitle = emptyState.querySelector("strong");
    const emptyDescription = emptyState.querySelector("small");
    if (rangeOrders.length) {
        emptyTitle.textContent = "Aún no hay ventas registradas";
        emptyDescription.textContent = "Registra una venta o un pedido para comenzar a ver la actividad.";
    } else {
        emptyTitle.textContent = "Aún no hay pedidos registrados";
        emptyDescription.textContent = "Registra pedidos de WhatsApp para comenzar a medir tus ventas.";
    }
}

function renderKpiSparklines(days) {
    const financialOrders = getFinancialOrdersInRange(Math.min(days, 7));
    const daily = new Map();
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (Math.min(days, 7) - 1));
    for (let index = 0; index < Math.min(days, 7); index++) {
        const day = new Date(start);
        day.setDate(start.getDate() + index);
        daily.set(getOrderDateKey(day), { revenue: 0, orders: 0, custom: 0, profit: 0, clients: new Set() });
    }
    financialOrders.forEach(order => {
        const values = daily.get(getOrderDateKey(getFinancialDate(order)));
        if (!values) return;
        values.orders += 1;
        values.revenue += getRecognizedRevenue(order);
        if (order.costRecorded) values.profit += getRecognizedRevenue(order) - order.productionCost;
        values.clients.add(order.phone.replace(/\D/g, "") || normalizeText(order.customer));
        if (isCustomizedOrder(order)) values.custom += 1;
    });
    state.expenses.filter(expense => {
        const date = new Date(expense.createdAt);
        return date >= start && date <= new Date();
    }).forEach(expense => {
        const values = daily.get(getOrderDateKey(expense.createdAt));
        if (values) values.profit -= Number(expense.amount) || 0;
    });

    document.querySelectorAll("[data-sparkline]").forEach(svg => {
        const metric = svg.dataset.sparkline;
        const values = [...daily.values()].map(item => metric === "clients" ? item.clients.size : item[metric] || 0);
        const max = Math.max(1, ...values.map(value => Math.abs(value)));
        const points = values.map((value, index) => {
            const x = values.length < 2 ? 0 : (index / (values.length - 1)) * 88;
            const y = 25 - (value / max) * 21;
            return [x, y];
        });
        const path = points.length
            ? `M${points[0][0]},${points[0][1].toFixed(2)}${points.slice(1).map((point, index) => {
                const previous = points[index];
                const middleX = (previous[0] + point[0]) / 2;
                const middleY = (previous[1] + point[1]) / 2;
                return ` Q${previous[0]},${previous[1].toFixed(2)} ${middleX},${middleY.toFixed(2)}`;
            }).join("")} T${points[points.length - 1][0]},${points[points.length - 1][1].toFixed(2)}`
            : "";
        const colors = {
            revenue: "#a855f7",
            orders: "#38bdf8",
            custom: "#ec4899",
            clients: "#10b981",
            profit: "#f59e0b"
        };
        const curve = document.createElementNS("http://www.w3.org/2000/svg", "path");
        curve.setAttribute("d", path);
        curve.setAttribute("fill", "none");
        curve.setAttribute("stroke", colors[metric] || "#f5b915");
        curve.setAttribute("stroke-width", "2.2");
        curve.setAttribute("stroke-linecap", "round");
        curve.setAttribute("stroke-linejoin", "round");
        svg.replaceChildren(curve);
    });
}

function renderCatalogDistribution() {
    const container = document.getElementById("catalog-distribution");
    const query = state.search;
    const products = state.products.filter(product => matchesSearch([product.nombre, product.categoria], query));
    const activeProducts = products.filter(product => product.activo === true);
    const counts = new Map();
    activeProducts.forEach(product => {
        const category = String(product.categoria || "Sin categoría").trim() || "Sin categoría";
        counts.set(category, (counts.get(category) || 0) + 1);
    });
    document.getElementById("catalog-product-count").textContent =
        `${activeProducts.length} ${activeProducts.length === 1 ? "activo" : "activos"}`;
    container.replaceChildren();

    if (state.apiStatus === "offline") {
        container.appendChild(createInlineMessage("No se pudo cargar el catálogo desde la API."));
        return;
    }
    if (!counts.size) {
        container.appendChild(createInlineMessage(query ? "No hay categorías que coincidan con la búsqueda." : "No hay productos activos para mostrar."));
        return;
    }

    const max = Math.max(...counts.values());
    [...counts.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es"))
        .slice(0, 6)
        .forEach(([category, count]) => {
            const row = document.createElement("div");
            row.className = "distribution-row";
            const label = document.createElement("span");
            label.textContent = category;
            const track = document.createElement("span");
            track.className = "distribution-track";
            const bar = document.createElement("span");
            bar.style.width = `${Math.max(8, (count / max) * 100)}%`;
            track.appendChild(bar);
            const total = document.createElement("small");
            total.textContent = `${count} ${count === 1 ? "producto" : "productos"}`;
            row.append(label, track, total);
            container.appendChild(row);
        });
}

function renderTopProducts(containerId = "top-products") {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.replaceChildren();
    const counts = new Map();
    getFinancialOrders().forEach(order => order.items.forEach(item => {
        const key = item.productId || normalizeText(item.productName);
        const current = counts.get(key) || { name: item.productName, count: 0, image: item.image };
        current.count += item.quantity;
        counts.set(key, current);
    }));

    const totalUnits = [...counts.values()].reduce((sum, item) => sum + item.count, 0);
    const ordered = [...counts.values()]
        .filter(item => matchesSearch([item.name]))
        .sort((a, b) => b.count - a.count)
        .slice(0, 4);
    if (containerId === "top-products") {
        document.getElementById("catalog-product-count").textContent = `${totalUnits} ${totalUnits === 1 ? "unidad" : "unidades"}`;
    }
    const maxCount = ordered[0]?.count || 1;
    const title = document.createElement("h3");
    title.textContent = "Más vendidos";
    container.appendChild(title);
    if (!ordered.length) {
        const message = document.createElement("span");
        message.className = "empty-inline";
        message.textContent = state.orders.length ? "Sin coincidencias." : "Aún no hay ventas registradas.";
        container.appendChild(message);
        return;
    }
    ordered.forEach((item, index) => {
        const row = document.createElement("div");
        row.className = "top-product-item";
        const rank = document.createElement("span");
        rank.className = "top-product-rank";
        rank.textContent = String(index + 1);
        const image = document.createElement("img");
        setImage(image, item.image, item.name);
        const details = document.createElement("span");
        details.className = "top-product-copy";
        const label = document.createElement("span");
        label.className = "top-product-name";
        label.textContent = item.name;
        const track = document.createElement("span");
        track.className = "top-product-track";
        track.setAttribute("role", "img");
        track.setAttribute(
            "aria-label",
            `${item.count} ${item.count === 1 ? "unidad vendida" : "unidades vendidas"}`
        );
        const bar = document.createElement("span");
        bar.style.width = `${Math.max(8, (item.count / maxCount) * 100)}%`;
        track.appendChild(bar);
        details.append(label, track);
        const countLabel = document.createElement("small");
        countLabel.className = "top-product-count";
        countLabel.textContent = `${item.count} ${item.count === 1 ? "unidad" : "unidades"}`;
        row.append(rank, image, details, countLabel);
        container.appendChild(row);
    });
}

function renderOrders() {
    if (!orderList) return;
    const orders = [...state.orders]
        .filter(order => state.orderStatus === "all" || order.status === state.orderStatus)
        .filter(order => matchesSearch(orderSearchValues(order)))
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    document.getElementById("orders-result-count").textContent =
        `${orders.length} ${orders.length === 1 ? "pedido" : "pedidos"}`;
    renderOrderRows(orderList, orders, {
        title: state.orders.length ? "No hay pedidos con estos filtros" : "Aún no hay pedidos registrados",
        message: state.orders.length
            ? "Cambia el estado o el término de búsqueda para ver más resultados."
            : "Registra manualmente los pedidos que coordinas por WhatsApp.",
        showRegister: state.orders.length === 0
    });
}

function renderSales() {
    const body = document.getElementById("sales-list");
    if (!body) return;
    const totals = getFinancialTotals();
    document.getElementById("sales-lifetime-total").textContent = formatCurrency(totals.revenue);
    document.getElementById("sales-paid-total").textContent = formatCurrency(totals.paid);
    document.getElementById("sales-receivable-total").textContent = formatCurrency(totals.receivable);
    document.getElementById("sales-profit-total").textContent = totals.profit === null ? "Pendiente" : formatCurrency(totals.profit);
    const query = normalizeText(`${state.search} ${document.getElementById("sales-search").value}`);
    const orders = [...state.orders]
        .filter(order => isCancelled(order) || isFinanciallyRecognized(order))
        .filter(order => !query || normalizeText(`${order.code} ${order.customer} ${order.phone}`).includes(query))
        .sort((a, b) => getFinancialDate(b) - getFinancialDate(a));
    document.getElementById("sales-result-count").textContent = `${orders.length} ${orders.length === 1 ? "registro" : "registros"}`;
    body.replaceChildren();
    if (!orders.length) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = 7;
        cell.textContent = state.orders.length ? "No hay ventas con esta búsqueda." : "Aún no hay ventas ni pedidos registrados.";
        row.appendChild(cell);
        body.appendChild(row);
        return;
    }
    orders.forEach(order => {
        const row = document.createElement("tr");
        const code = document.createElement("td");
        const codeStrong = document.createElement("strong");
        codeStrong.textContent = `${order.kind === "sale" ? "Venta" : "Pedido"} #${order.code}`;
        const date = document.createElement("small");
        date.textContent = `${formatDate(order.createdAt)} · ${order.status}`;
        code.append(codeStrong, date);
        const customer = document.createElement("td");
        customer.textContent = order.customer;
        const total = document.createElement("td");
        total.textContent = isCancelled(order) ? "Excluido" : formatCurrency(order.total);
        const paid = document.createElement("td");
        paid.textContent = formatCurrency(getPaidAmount(order));
        const due = document.createElement("td");
        due.textContent = isCancelled(order) ? "—" : formatCurrency(getReceivable(order));
        const profit = document.createElement("td");
        profit.textContent = isCancelled(order)
            ? "Excluido"
            : order.costRecorded
                ? formatCurrency(getRecognizedRevenue(order) - order.productionCost)
                : "Pendiente";
        const action = document.createElement("td");
        const costButton = document.createElement("button");
        costButton.type = "button";
        costButton.className = "table-action";
        costButton.dataset.action = "edit-cost";
        costButton.dataset.id = order.id;
        costButton.textContent = order.costRecorded ? "Editar costo" : "Registrar costo";
        action.appendChild(costButton);
        if (!isCancelled(order) && getReceivable(order) > 0) {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "table-action";
            button.dataset.action = "add-payment";
            button.dataset.id = order.id;
            button.textContent = "Abonar";
            action.appendChild(button);
        } else if (isCancelled(order)) {
            action.append(" ", "Cancelado");
        } else {
            action.append(" ", "Pagado");
        }
        row.append(code, customer, total, paid, due, profit, action);
        body.appendChild(row);
    });
}

function renderDesigns() {
    const container = document.getElementById("designs-list");
    if (!container) return;
    const categories = [...new Set(state.designs.map(design => String(design.category || "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));
    const filter = document.getElementById("design-category-filter");
    const selected = filter.value;
    filter.replaceChildren(new Option("Todas", "all"));
    categories.forEach(category => filter.add(new Option(category, category)));
    filter.value = categories.includes(selected) ? selected : "all";
    const designs = state.designs.filter(design => (filter.value === "all" || design.category === filter.value)
        && matchesSearch([design.name, design.category, design.notes, design.productName]));
    document.getElementById("design-count").textContent = `${designs.length} ${designs.length === 1 ? "diseño" : "diseños"}`;
    container.replaceChildren();
    if (!designs.length) {
        container.appendChild(createEmptyState("Biblioteca vacía", "Agrega artes de referencia para relacionarlos con tus productos.", false));
        return;
    }
    designs.forEach(design => {
        const card = document.createElement("article");
        card.className = "design-card";
        card.dataset.action = "view-design";
        card.dataset.id = design.id;
        card.tabIndex = 0;
        card.setAttribute("role", "group");
        card.setAttribute("aria-label", `Ver diseño ${design.name}`);
        const preview = document.createElement("button");
        preview.type = "button";
        preview.className = "design-card-preview";
        preview.dataset.action = "view-design";
        preview.dataset.id = design.id;
        preview.setAttribute("aria-label", `Ver diseño ${design.name}`);
        const image = document.createElement("img");
        image.src = design.image;
        image.alt = design.name;
        image.loading = "lazy";
        image.decoding = "async";
        preview.appendChild(image);
        const copy = document.createElement("div");
        copy.className = "design-card-copy";
        const title = document.createElement("strong");
        title.textContent = design.name;
        const category = document.createElement("span");
        category.textContent = design.category;
        const association = document.createElement("small");
        association.textContent = design.productName ? `Producto: ${design.productName}` : "Sin producto asociado";
        copy.append(title, category, association);
        if (design.notes) {
            const note = document.createElement("p");
            note.textContent = design.notes;
            copy.appendChild(note);
        }
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "table-action is-danger";
        remove.dataset.action = "delete-design";
        remove.dataset.id = design.id;
        remove.textContent = "Eliminar";
        const view = document.createElement("button");
        view.type = "button";
        view.className = "button button-secondary design-card-view";
        view.dataset.action = "view-design";
        view.dataset.id = design.id;
        view.textContent = "Ver diseño";
        copy.append(view, remove);
        card.append(preview, copy);
        container.appendChild(card);
    });
}

function getInventoryItem(id) {
    return state.inventory.find(item => item.id === id);
}

function isLowStock(item) {
    return item.stock <= item.minimum;
}

function renderInventorySummary() {
    const container = document.getElementById("inventory-summary-list");
    if (!container) return;
    container.replaceChildren();
    const visible = [...state.inventory].sort((a, b) => Number(isLowStock(b)) - Number(isLowStock(a)) || a.stock - b.stock).slice(0, 5);
    if (!visible.length) {
        container.appendChild(createInlineMessage("No hay insumos registrados."));
        return;
    }
    visible.forEach(item => {
        const row = document.createElement("div");
        row.className = "inventory-summary-row";
        const name = document.createElement("span");
        name.textContent = item.name;
        const stock = document.createElement("strong");
        stock.textContent = `${item.stock} u.`;
        const status = document.createElement("span");
        status.className = `stock-status${isLowStock(item) ? " is-low" : ""}`;
        status.textContent = isLowStock(item) ? "!" : "✓";
        status.setAttribute("aria-label", isLowStock(item) ? "Stock bajo" : "Stock suficiente");
        row.append(name, stock, status);
        container.appendChild(row);
    });
}

function renderInventory() {
    const container = document.getElementById("inventory-list");
    if (!container) return;
    container.replaceChildren();
    const lowItems = state.inventory.filter(isLowStock);
    const alert = document.getElementById("inventory-alert");
    alert.hidden = lowItems.length === 0;
    alert.textContent = lowItems.length
        ? `${lowItems.length} insumo${lowItems.length === 1 ? "" : "s"} con stock igual o menor al mínimo: ${lowItems.map(item => item.name).join(", ")}.`
        : "";
    state.inventory.filter(item => matchesSearch([item.name])).forEach(item => {
        const card = document.createElement("article");
        card.className = `inventory-card${isLowStock(item) ? " is-low" : ""}`;
        const icon = document.createElement("span");
        icon.className = "inventory-card-icon";
        icon.innerHTML = '<i class="fa-solid fa-box" aria-hidden="true"></i>';
        const details = document.createElement("div");
        details.className = "inventory-card-details";
        const name = document.createElement("strong");
        name.textContent = item.name;
        const code = document.createElement("small");
        code.textContent = `${item.stock} unidades · mínimo ${item.minimum}`;
        details.append(name, code);
        const badge = document.createElement("span");
        badge.className = `inventory-stock-badge${isLowStock(item) ? " is-low" : ""}`;
        badge.textContent = isLowStock(item) ? "Stock bajo" : "Disponible";
        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "button button-secondary inventory-edit";
        edit.dataset.action = "edit-inventory";
        edit.dataset.id = item.id;
        edit.textContent = "Actualizar";
        card.append(icon, details, badge, edit);
        container.appendChild(card);
    });
    renderInventorySummary();
}

function renderReports() {
    const totals = getFinancialTotals();
    document.getElementById("report-revenue").textContent = formatCurrency(totals.revenue);
    document.getElementById("report-costs").textContent = formatCurrency(totals.costs);
    document.getElementById("report-expenses").textContent = formatCurrency(totals.expenses);
    document.getElementById("report-profit").textContent = totals.profit === null ? "Pendiente" : formatCurrency(totals.profit);
    document.getElementById("report-receivable").textContent = formatCurrency(totals.receivable);
    const completeness = document.getElementById("report-completeness-alert");
    completeness.hidden = totals.missingCosts === 0;
    completeness.textContent = totals.missingCosts
        ? `La ganancia real no se muestra hasta completar el costo de producción de ${totals.missingCosts} pedido${totals.missingCosts === 1 ? "" : "s"}. Puedes registrarlo desde Ventas.`
        : "";
    const expensesList = document.getElementById("expenses-list");
    expensesList.replaceChildren();
    if (!state.expenses.length) {
        expensesList.appendChild(createInlineMessage("Aún no se registran gastos operativos."));
    } else {
        [...state.expenses].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).forEach(expense => {
            const row = document.createElement("article");
            row.className = "expense-row";
            const description = document.createElement("strong");
            description.textContent = expense.description;
            const date = document.createElement("small");
            date.textContent = formatDate(expense.createdAt);
            const amount = document.createElement("b");
            amount.textContent = formatCurrency(expense.amount);
            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "table-action is-danger";
            remove.dataset.action = "delete-expense";
            remove.dataset.id = expense.id;
            remove.textContent = "Eliminar";
            row.append(description, date, amount, remove);
            expensesList.appendChild(row);
        });
    }

    renderTopProducts("report-top-products");
    const alerts = document.getElementById("report-stock-alerts");
    alerts.replaceChildren();
    const lowItems = state.inventory.filter(isLowStock);
    if (!lowItems.length) {
        alerts.appendChild(createInlineMessage("No hay insumos bajo su nivel mínimo."));
        return;
    }
    lowItems.forEach(item => {
        const row = document.createElement("div");
        row.className = "inventory-summary-row";
        const name = document.createElement("span");
        name.textContent = item.name;
        const stock = document.createElement("strong");
        stock.textContent = `${item.stock} / ${item.minimum} u.`;
        const warning = document.createElement("span");
        warning.className = "stock-status is-low";
        warning.textContent = "!";
        row.append(name, stock, warning);
        alerts.appendChild(row);
    });
}

function csvCell(value) {
    return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function csvTextCell(value) {
    const text = String(value ?? "");
    return csvCell(/^[\u0000-\u0020]*[=+\-@]/.test(text) ? `'${text}` : text);
}

function formatCsvAmount(value) {
    return Number(value || 0).toFixed(2).replace(".", ",");
}

function downloadCsvContent(filename, header, rows) {
    const content = `\uFEFF${[header.map(csvCell).join(";"), ...rows].join("\r\n")}`;
    const file = new Blob([content], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportReportCSV() {
    const header = ["Fecha", "Código", "Cliente", "Producto", "Estado", "Total S/", "Costo S/", "Ganancia S/"];
    const rows = [...getFinancialOrders()]
        .sort((a, b) => getFinancialDate(a) - getFinancialDate(b))
        .map(order => {
            const revenue = getRecognizedRevenue(order);
            return [
                csvTextCell(getOrderDateKey(getFinancialDate(order))),
                csvTextCell(order.code),
                csvTextCell(order.customer),
                csvTextCell(order.items.map(item => `${item.productName} x ${item.quantity}`).join(" / ")),
                csvTextCell(order.status),
                formatCsvAmount(revenue),
                order.costRecorded ? formatCsvAmount(order.productionCost) : "",
                order.costRecorded ? formatCsvAmount(revenue - order.productionCost) : ""
            ].map((value, index) => index < 5 ? value : csvCell(value)).join(";");
        });
    downloadCsvContent(`subli-inca-reporte-${getOrderDateKey(new Date())}.csv`, header, rows);
}

function renderSettings() {
    const values = {
        "setting-business-name": state.settings.businessName,
        "setting-legal-id": state.settings.legalId,
        "setting-whatsapp": state.settings.whatsapp,
        "setting-low-stock": String(state.settings.lowStockThreshold),
        "setting-receipt-message": state.settings.receiptMessage
    };
    Object.entries(values).forEach(([id, value]) => {
        const field = document.getElementById(id);
        if (document.activeElement !== field) field.value = value;
    });
}

function getConsolidatedClients() {
    const clients = new Map();
    state.orders.filter(order => !isCancelled(order)).forEach(order => {
        const key = order.phone.replace(/\D/g, "") || normalizeText(order.customer);
        const client = clients.get(key) || {
            name: order.customer,
            phone: order.phone,
            orders: 0,
            total: 0,
            receivable: 0,
            history: [],
            latest: order.createdAt
        };
        if (order.phone && !client.phone) client.phone = order.phone;
        client.orders += 1;
        client.total += order.total;
        client.receivable += getReceivable(order);
        client.history.push({
            code: order.code,
            createdAt: order.createdAt,
            total: order.total,
            receivable: getReceivable(order),
            items: order.items.map(item => `${item.productName} × ${item.quantity}`).join(", ")
        });
        if (new Date(order.createdAt) > new Date(client.latest)) {
            client.latest = order.createdAt;
            client.name = order.customer || client.name;
        }
        clients.set(key, client);
    });
    return [...clients.values()]
        .map(client => ({
            ...client,
            history: [...client.history].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        }))
        .sort((a, b) => new Date(b.latest) - new Date(a.latest));
}

function getFilteredClients(allClients = getConsolidatedClients()) {
    return allClients.filter(client => {
        const searchable = [client.name, client.phone, ...client.history.flatMap(entry => [entry.code, entry.items])];
        if (!matchesSearch(searchable)) return false;
        if (state.clientFilter === "debt") return client.receivable > 0;
        if (state.clientFilter === "frequent") return client.orders >= 2;
        return true;
    });
}

function buildClientWhatsAppUrl(client) {
    const digits = String(client.phone || "").replace(/\D/g, "");
    if (!digits) return "";
    const waDigits = digits.startsWith("51") && digits.length >= 11 ? digits : `51${digits}`;
    const latestCode = client.history[0]?.code;
    const business = state.settings.businessName || "SUBLI-INCA";
    const text = client.receivable > 0
        ? `Hola ${client.name}, te saludamos de ${business} para hacer seguimiento a tu pedido${latestCode ? ` #${latestCode}` : ""}. Tienes un saldo pendiente de ${formatCurrency(client.receivable)}. ¿En qué podemos ayudarte?`
        : `Hola ${client.name}, te saludamos de ${business} para hacer seguimiento a tu pedido${latestCode ? ` #${latestCode}` : ""}. ¿Cómo te fue con tu compra o te gustaría cotizar un nuevo diseño?`;
    return `https://wa.me/${waDigits}?text=${encodeURIComponent(text)}`;
}

function exportClientsCSV() {
    const clients = getFilteredClients();
    const header = ["Cliente", "Teléfono", "Pedidos", "Total vendido S/", "Saldo pendiente S/", "Último pedido", "Últimas compras"];
    const rows = clients.map(client => [
        csvTextCell(client.name),
        csvTextCell(client.phone || ""),
        csvCell(String(client.orders)),
        csvCell(formatCsvAmount(client.total)),
        csvCell(formatCsvAmount(client.receivable)),
        csvTextCell(getOrderDateKey(client.latest)),
        csvTextCell(client.history.map(entry => `#${entry.code}: ${entry.items} (${formatDate(entry.createdAt)})`).join(" | "))
    ].join(";"));
    downloadCsvContent(`subli-inca-clientes-${getOrderDateKey(new Date())}.csv`, header, rows);
}

function renderClients() {
    const allClients = getConsolidatedClients();
    const debtClients = allClients.filter(client => client.receivable > 0);
    const totalReceivable = debtClients.reduce((sum, client) => sum + client.receivable, 0);
    const totalEl = document.getElementById("clients-total-count");
    const debtEl = document.getElementById("clients-debt-count");
    const receivableEl = document.getElementById("clients-receivable-total");
    const resultCountEl = document.getElementById("clients-result-count");
    if (totalEl) totalEl.textContent = String(allClients.length);
    if (debtEl) debtEl.textContent = String(debtClients.length);
    if (receivableEl) receivableEl.textContent = formatCurrency(totalReceivable);

    document.querySelectorAll("[data-client-filter]").forEach(button => {
        button.classList.toggle("is-active", button.dataset.clientFilter === state.clientFilter);
    });

    const ordered = getFilteredClients(allClients);
    if (resultCountEl) {
        resultCountEl.textContent = `${ordered.length} ${ordered.length === 1 ? "cliente" : "clientes"}`;
    }

    clientsList.replaceChildren();
    if (!ordered.length) {
        const hasOrders = state.orders.some(order => !isCancelled(order));
        clientsList.appendChild(createEmptyState(
            hasOrders ? "No encontramos clientes" : "Aún no hay clientes registrados",
            hasOrders
                ? "Prueba con otro filtro o término de búsqueda."
                : "Los clientes aparecerán aquí al registrar pedidos manuales o finalizar compras desde la tienda.",
            !hasOrders,
            "Registrar pedido manual"
        ));
        return;
    }

    ordered.forEach(client => {
        const card = document.createElement("article");
        card.className = "client-card";

        const header = document.createElement("div");
        header.className = "client-card-header";
        const avatar = document.createElement("span");
        avatar.className = "client-avatar";
        avatar.textContent = client.name.charAt(0).toUpperCase() || "?";

        const copy = document.createElement("div");
        copy.className = "client-card-copy";
        const name = document.createElement("strong");
        name.textContent = client.name;

        const sub = document.createElement("div");
        sub.className = "client-card-sub";
        const phone = document.createElement(client.phone ? "a" : "span");
        phone.textContent = client.phone || "Teléfono no registrado";
        const waUrl = buildClientWhatsAppUrl(client);
        if (waUrl) {
            phone.href = waUrl;
            phone.target = "_blank";
            phone.rel = "noopener noreferrer";
        }
        const latest = document.createElement("span");
        latest.textContent = `Último: ${formatDate(client.latest)}`;
        sub.append(phone, latest);
        copy.append(name, sub);
        header.append(avatar, copy);

        const badges = document.createElement("div");
        badges.className = "client-badges";

        const ordersBadge = document.createElement("span");
        ordersBadge.className = "client-badge";
        ordersBadge.textContent = `${client.orders} ${client.orders === 1 ? "pedido" : "pedidos"}`;

        const totalBadge = document.createElement("span");
        totalBadge.className = "client-badge is-revenue";
        totalBadge.textContent = `Vendido: ${formatCurrency(client.total)}`;

        const debtBadge = document.createElement("span");
        debtBadge.className = `client-badge ${client.receivable > 0 ? "is-debt" : "is-clear"}`;
        debtBadge.textContent = client.receivable > 0
            ? `Por cobrar: ${formatCurrency(client.receivable)}`
            : `Saldo: ${formatCurrency(0)}`;

        badges.append(ordersBadge, totalBadge, debtBadge);

        const purchases = document.createElement("div");
        purchases.className = "client-purchases";
        const purchasesTitle = document.createElement("p");
        purchasesTitle.className = "client-purchases-title";
        purchasesTitle.textContent = "Últimas compras";

        const VISIBLE_PURCHASES = 2;
        const visibleHistory = client.history.slice(0, VISIBLE_PURCHASES);
        const extraHistory = client.history.slice(VISIBLE_PURCHASES);

        const buildPurchaseItem = entry => {
            const li = document.createElement("li");
            li.className = "client-purchase-item";
            const itemsText = document.createElement("span");
            itemsText.className = "client-purchase-desc";
            const descText = `#${entry.code} · ${entry.items || "Pedido personalizado"}`;
            itemsText.textContent = descText;
            itemsText.title = descText;
            const entryMeta = document.createElement("span");
            entryMeta.className = "client-purchase-meta";
            entryMeta.textContent = `${formatCurrency(entry.total)} · ${formatDate(entry.createdAt)}`;
            li.append(itemsText, entryMeta);
            return li;
        };

        const purchaseList = document.createElement("ul");
        purchaseList.className = "client-purchase-list";
        visibleHistory.forEach(entry => purchaseList.appendChild(buildPurchaseItem(entry)));
        purchases.append(purchasesTitle, purchaseList);

        if (extraHistory.length > 0) {
            const extraCount = extraHistory.length;
            const collapsedLabel = `Ver ${extraCount} ${extraCount === 1 ? "pedido" : "pedidos"} más ▾`;

            const overflowList = document.createElement("ul");
            overflowList.className = "client-purchase-list client-purchase-overflow";
            overflowList.hidden = true;
            extraHistory.forEach(entry => overflowList.appendChild(buildPurchaseItem(entry)));

            const toggleBtn = document.createElement("button");
            toggleBtn.type = "button";
            toggleBtn.className = "client-history-toggle";
            toggleBtn.setAttribute("aria-expanded", "false");
            toggleBtn.textContent = collapsedLabel;
            toggleBtn.addEventListener("click", () => {
                const willOpen = overflowList.hidden;
                overflowList.hidden = !willOpen;
                toggleBtn.setAttribute("aria-expanded", String(willOpen));
                toggleBtn.classList.toggle("is-open", willOpen);
                toggleBtn.textContent = willOpen ? "Ocultar pedidos ▴" : collapsedLabel;
            });

            purchases.append(toggleBtn, overflowList);
        }

        const actions = document.createElement("div");
        actions.className = "client-card-actions";

        if (waUrl) {
            const waLink = document.createElement("a");
            waLink.className = "button button-secondary client-wa-button";
            waLink.href = waUrl;
            waLink.target = "_blank";
            waLink.rel = "noopener noreferrer";
            waLink.innerHTML = '<i class="fa-brands fa-whatsapp" aria-hidden="true"></i> WhatsApp';
            actions.appendChild(waLink);
        } else {
            const waDisabled = document.createElement("button");
            waDisabled.type = "button";
            waDisabled.className = "button button-secondary client-wa-button";
            waDisabled.disabled = true;
            waDisabled.innerHTML = '<i class="fa-brands fa-whatsapp" aria-hidden="true"></i> Sin WhatsApp';
            actions.appendChild(waDisabled);
        }

        const newOrderBtn = document.createElement("button");
        newOrderBtn.type = "button";
        newOrderBtn.className = "button button-primary client-order-btn";
        newOrderBtn.dataset.action = "new-order-client";
        newOrderBtn.dataset.customer = client.name;
        newOrderBtn.dataset.phone = client.phone || "";
        newOrderBtn.innerHTML = '<i class="fa-solid fa-plus" aria-hidden="true"></i> Pedido';
        actions.appendChild(newOrderBtn);

        card.append(header, badges, purchases, actions);
        clientsList.appendChild(card);
    });
}

function renderOrderRows(container, orders, empty) {
    container.replaceChildren();
    if (!orders.length) {
        container.appendChild(createEmptyState(empty.title, empty.message, empty.showRegister, "Registrar pedido manual"));
        return;
    }
    orders.forEach(order => container.appendChild(createOrderRow(order)));
}

function getReferenceDownloadName(order, item, refImg) {
    const mimeMatch = /^data:image\/([a-z0-9+.-]+);/i.exec(String(refImg || ""));
    let ext = mimeMatch ? mimeMatch[1].toLowerCase() : "png";
    if (ext === "jpeg") ext = "jpg";
    if (ext.includes("+")) ext = ext.split("+")[0];
    const safeProduct = (item?.productName || "diseno").replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "diseno";
    const safeCode = (order?.code || "pedido").replace(/[^a-zA-Z0-9_-]+/g, "_");
    return `${safeCode}-${safeProduct}.${ext}`;
}

async function downloadReferenceImage(refImg, filename) {
    const resolvedUrl = getProductImageUrl(refImg);
    const triggerDownload = href => {
        const link = document.createElement("a");
        link.href = href;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
    };
    if (/^data:/i.test(resolvedUrl)) {
        triggerDownload(resolvedUrl);
        return;
    }
    try {
        const response = await fetch(resolvedUrl);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const blobUrl = URL.createObjectURL(await response.blob());
        triggerDownload(blobUrl);
        setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    } catch {
        triggerDownload(resolvedUrl);
    }
}

function openReferenceImagePreview(order, item, refImg) {
    if (!referenceImageModal || !refImg) return;
    const previewImage = document.getElementById("reference-modal-image");
    const productName = item?.productName || "Diseño de referencia";
    setImage(previewImage, refImg, `Diseño ${productName}`);
    document.getElementById("reference-modal-title").textContent = productName;
    const infoParts = [
        order?.code ? `#${order.code}` : "",
        item ? `${item.quantity || 1} x ${productName}` : "",
        item?.variant || "",
        item?.color || ""
    ].filter(Boolean);
    document.getElementById("reference-modal-info").textContent = infoParts.join(" · ");
    const downloadButton = document.getElementById("reference-modal-download");
    downloadButton.dataset.refImg = refImg;
    downloadButton.dataset.filename = getReferenceDownloadName(order, item, refImg);
    openModal(referenceImageModal, "#reference-modal-download");
}

function createOrderItemReferenceBox(order, item, compact = false) {
    const refImg = item?.referenceImage || item?.imagenReferencia || "";
    if (!refImg) return null;

    const refBox = document.createElement("div");
    refBox.className = compact ? "order-item-ref" : "order-modal-item-ref";
    if (compact) refBox.style.cssText = "display:flex;align-items:center;gap:8px;flex-shrink:0;";

    const thumb = document.createElement("img");
    thumb.className = "order-modal-item-thumb";
    thumb.width = 48;
    thumb.height = 48;
    thumb.style.cssText = "width:48px;height:48px;min-width:48px;min-height:48px;max-width:48px;max-height:48px;object-fit:cover;border-radius:8px;border:1px solid rgba(255,255,255,0.16);cursor:pointer;display:block;";
    setImage(thumb, refImg, `Diseño ${item.productName || "adjunto"}`);
    thumb.addEventListener("click", () => openReferenceImagePreview(order, item, refImg));

    const actions = document.createElement("div");
    actions.className = "order-modal-item-actions";
    if (compact) actions.style.cssText = "display:flex;flex-direction:column;gap:4px;";

    const viewBtn = document.createElement("button");
    viewBtn.type = "button";
    viewBtn.className = "table-action";
    if (compact) viewBtn.style.cssText = "font-size:11px;padding:3px 7px;text-align:center;";
    viewBtn.textContent = "Ver diseño";
    viewBtn.addEventListener("click", () => openReferenceImagePreview(order, item, refImg));

    const filename = getReferenceDownloadName(order, item, refImg);
    const dlBtn = document.createElement("button");
    dlBtn.type = "button";
    dlBtn.className = "table-action";
    if (compact) dlBtn.style.cssText = "font-size:11px;padding:3px 7px;text-align:center;";
    dlBtn.textContent = "Descargar";
    dlBtn.addEventListener("click", () => downloadReferenceImage(refImg, filename));

    actions.append(viewBtn, dlBtn);
    refBox.append(thumb, actions);
    return refBox;
}

function appendOrderItemDetails(details, order, item) {
    const itemWrap = document.createElement("div");
    itemWrap.className = "order-item-entry";
    itemWrap.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.06);";

    const info = document.createElement("div");
    info.style.cssText = "display:flex;flex-direction:column;gap:2px;min-width:0;flex:1;";

    const productLine = document.createElement("span");
    productLine.textContent = `${item.quantity} x ${item.productName}`;

    const variantLine = document.createElement("small");
    variantLine.textContent = item.variant || "Estándar";

    info.append(productLine, variantLine);
    itemWrap.appendChild(info);

    const refBox = createOrderItemReferenceBox(order, item, true);
    if (refBox) itemWrap.appendChild(refBox);

    details.appendChild(itemWrap);
}

function appendOrderItemsToggle(details, order, maxVisible) {
    const extraItems = order.items.slice(maxVisible);
    if (!extraItems.length) return;

    const extraContainer = document.createElement("div");
    extraContainer.style.display = "none";
    extraItems.forEach(item => appendOrderItemDetails(extraContainer, order, item));

    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "table-action";
    toggleBtn.style.cssText = "margin-top:6px;font-size:12px;align-self:flex-start;";
    toggleBtn.textContent = `Ver todos los productos (${order.items.length})`;

    let expanded = false;
    toggleBtn.addEventListener("click", () => {
        expanded = !expanded;
        extraContainer.style.display = expanded ? "block" : "none";
        toggleBtn.textContent = expanded
            ? "Ocultar productos adicionales"
            : `Ver todos los productos (${order.items.length})`;
    });

    details.append(extraContainer, toggleBtn);
}

function createOrderRow(order) {
    const row = document.createElement("article");
    row.className = "order-row";
    row.dataset.searchText = normalizeText(orderSearchValues(order).join(" "));

    const image = document.createElement("img");
    image.className = "order-image";
    const firstItem = order.items[0];
    const product = state.products.find(item => String(item.id) === String(firstItem?.productId));
    // Imagen principal: siempre foto del producto del catálogo (item.image), nunca referenceImage
    setImage(image, firstItem?.image || product?.imagen, firstItem?.productName || "Pedido SUBLI-INCA");

    const main = document.createElement("div");
    main.className = "order-main";
    const code = document.createElement("span");
    code.className = "order-code";
    code.textContent = `#${order.code}`;
    const customer = document.createElement("strong");
    customer.textContent = order.customer;
    const date = document.createElement("small");
    date.textContent = `${order.phone || "Sin teléfono"} · ${formatDate(order.createdAt)}`;
    main.append(code, customer, date);

    const details = document.createElement("div");
    details.className = "order-details";
    const MAX_VISIBLE_ITEMS = 2;
    const visibleItems = order.items.slice(0, MAX_VISIBLE_ITEMS);
    visibleItems.forEach(item => appendOrderItemDetails(details, order, item));
    if (!order.items.length) {
        const productLine = document.createElement("span");
        productLine.textContent = "Detalle de producto no disponible";
        details.appendChild(productLine);
    } else if (order.items.length > MAX_VISIBLE_ITEMS) {
        appendOrderItemsToggle(details, order, MAX_VISIBLE_ITEMS);
    }

    const status = document.createElement("select");
    status.setAttribute("aria-label", `Estado de ${order.code}`);
    status.dataset.orderStatus = order.id;
    ORDER_STATUSES.forEach(value => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = value;
        option.selected = value === order.status;
        status.appendChild(option);
    });

    const total = document.createElement("div");
    total.className = "order-total";
    const amount = document.createElement("strong");
    amount.className = "order-total-value";
    amount.textContent = formatCurrency(order.total);
    total.appendChild(amount);
    if (!isCancelled(order) && getReceivable(order) > 0) {
        const payment = document.createElement("button");
        payment.type = "button";
        payment.className = "table-action";
        payment.dataset.action = "add-payment";
        payment.dataset.id = order.id;
        payment.textContent = "Abonar";
        total.appendChild(payment);
    }
    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "table-action";
    edit.dataset.action = "edit-order";
    edit.dataset.id = order.id;
    edit.textContent = "Editar";
    total.appendChild(edit);

    row.append(image, main, details, status, total);
    return row;
}


function createRecentOrder(order) {
    const row = document.createElement("article");
    row.className = "recent-order";
    const image = document.createElement("img");
    image.className = "recent-order-image";
    const firstItem = order.items[0];
    const product = state.products.find(item => String(item.id) === String(firstItem?.productId));
    setImage(image, firstItem?.image || product?.imagen, firstItem?.productName || "Pedido SUBLI-INCA");

    const copy = document.createElement("div");
    copy.className = "recent-order-copy";
    const code = document.createElement("strong");
    code.textContent = `#${order.code}`;
    const customer = document.createElement("span");
    customer.textContent = `${order.customer} · ${firstItem?.productName || "Pedido personalizado"}`;
    const date = document.createElement("small");
    date.textContent = formatDate(order.createdAt);
    copy.append(code, customer, date);

    const side = document.createElement("div");
    side.className = "recent-order-side";
    const badge = document.createElement("span");
    badge.className = `status-badge ${statusClass(order.status)}`;
    badge.textContent = order.status;
    const total = document.createElement("strong");
    total.textContent = formatCurrency(order.total);
    side.append(badge, total);

    row.append(image, copy, side);
    return row;
}

function statusClass(status) {
    return `status-${normalizeText(status).replace(/\s+/g, "-")}`;
}

function createEmptyState(title, message, canRegister, buttonLabel) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    const icon = document.createElement("i");
    icon.className = "fa-solid fa-inbox";
    icon.setAttribute("aria-hidden", "true");
    const heading = document.createElement("strong");
    heading.textContent = title;
    const description = document.createElement("p");
    description.textContent = message;
    empty.append(icon, heading, description);
    if (canRegister) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "button button-primary";
        button.dataset.action = "register-order";
        button.textContent = `+ ${buttonLabel}`;
        empty.appendChild(button);
    }
    return empty;
}

function createInlineMessage(text) {
    const message = document.createElement("div");
    message.className = "empty-inline";
    message.textContent = text;
    return message;
}

function renderProducts() {
    if (!productContainer) return;
    productContainer.replaceChildren();
    const query = normalizeText(`${state.search} ${state.productSearch}`);
    const products = state.products.filter(product =>
        (state.productCategory === "Todos" || product.categoria === state.productCategory) &&
        (!query || normalizeText(`${product.nombre || ""} ${product.categoria || ""} ${product.descripcion || ""}`).includes(query))
    );

    if (!state.products.length) {
        const empty = createEmptyState(
            state.apiStatus === "offline" ? "No se pudo cargar el catálogo" : "El catálogo está vacío",
            state.apiStatus === "offline"
                ? "Revisa la conexión al backend y vuelve a intentar."
                : "Agrega el primer producto para publicarlo en la tienda.",
            false
        );
        if (state.apiStatus === "offline") {
            const retry = document.createElement("button");
            retry.type = "button";
            retry.className = "button button-secondary";
            retry.dataset.action = "reload-products";
            retry.textContent = "Reintentar conexión";
            empty.appendChild(retry);
        } else {
            const add = document.createElement("button");
            add.type = "button";
            add.className = "button button-primary";
            add.dataset.action = "add-product";
            add.textContent = "+ Agregar Producto";
            empty.appendChild(add);
        }
        productContainer.appendChild(empty);
        updateProductSummary();
        return;
    }
    if (!products.length) {
        productContainer.appendChild(createEmptyState("Sin coincidencias", "Prueba con otro nombre o categoría.", false));
        updateProductSummary();
        return;
    }
    products.forEach(product => productContainer.appendChild(createProductCard(product)));
    updateProductSummary();
}

function updateProductSummary() {
    const active = state.products.filter(product => product.activo === true).length;
    document.getElementById("total-productos").textContent = String(state.products.length);
    document.getElementById("total-activos").textContent = String(active);
    document.getElementById("total-inactivos").textContent = String(state.products.length - active);
}

function createProductCard(product) {
    const card = document.createElement("article");
    card.className = "product-card";
    card.dataset.id = String(product.id);
    const image = document.createElement("img");
    image.className = "product-card-image";
    setImage(image, product.imagen, product.nombre || "Producto SUBLI-INCA");

    const body = document.createElement("div");
    body.className = "product-card-body";
    const top = document.createElement("div");
    top.className = "product-card-top";
    const title = document.createElement("h3");
    title.textContent = product.nombre || "Producto sin nombre";
    const category = document.createElement("span");
    category.className = "product-category-pill";
    category.textContent = product.categoria || "Sin categoría";
    top.append(title, category);

    const description = document.createElement("p");
    description.className = "product-card-description";
    description.textContent = product.descripcion || "Sin descripción.";
    const bottom = document.createElement("div");
    bottom.className = "product-card-bottom";
    const price = document.createElement("strong");
    price.className = "product-price";
    price.textContent = formatCurrency(product.precio);
    const active = product.activo === true;
    const status = document.createElement("span");
    status.className = `product-status${active ? " is-active" : ""}`;
    status.textContent = active ? "Activo" : "Inactivo";
    bottom.append(price, status);

    const actions = document.createElement("div");
    actions.className = "product-card-actions";
    actions.append(
        createProductAction("Editar", "edit-product", product.id),
        createProductAction(active ? "Desactivar" : "Activar", "toggle-product", product.id),
        createProductAction("Eliminar", "delete-product", product.id, "delete-product")
    );
    body.append(top, description, bottom, actions);
    card.append(image, body);
    return card;
}

function createProductAction(label, action, id, extraClass = "") {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.action = action;
    button.dataset.id = String(id);
    button.className = extraClass;
    button.textContent = label;
    return button;
}

function populateProductCategoryFilter() {
    const filter = document.getElementById("filtro-categoria-admin");
    const currentValue = filter.value;
    const categories = [...new Set(state.products.map(product => String(product.categoria || "").trim()).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, "es"));
    filter.replaceChildren(new Option("Todas las categorías", "Todos"));
    categories.forEach(category => filter.add(new Option(category, category)));
    state.productCategory = categories.includes(currentValue) ? currentValue : "Todos";
    filter.value = state.productCategory;
}

function getDefaultRecipe(product = {}) {
    const text = normalizeText(`${product.nombre || product.productName || ""} ${product.variant || ""}`);
    const category = normalizeText(product.categoria || product.category || "");
    let baseId = "base-personalizada";
    if (/taza/.test(text)) baseId = /15\s?oz|15\s?onzas/.test(text) ? "taza-15oz" : "taza-11oz";
    else if (/gorra|trucker/.test(text) || category === "gorras") baseId = "gorra-trucker";
    else if (/polera|hoodie|sudadera/.test(text)) baseId = "polera";
    else if (/tomatodo|botella/.test(text) || category === "tomatodos") baseId = "tomatodo-600";
    else if (category === "polos") baseId = /negro|black/.test(text) ? "polo-negro" : "polo-blanco";
    else if (category === "termos") baseId = "termo";
    else if (category === "llaveros") baseId = "llavero";
    else if (category === "pijamas") baseId = "pijama";
    return { baseId, baseQuantity: 1, paperQuantity: 1 };
}

function getProductRecipe(product) {
    const saved = state.productRecipes[String(product?.id || "")];
    return saved || getDefaultRecipe(product || {});
}

function getItemConsumption(item, manualBaseId = "auto") {
    const defaultRecipe = state.productRecipes[String(item.productId)] || getDefaultRecipe(item);
    const recipe = manualBaseId !== "auto"
        ? { ...defaultRecipe, baseId: manualBaseId, baseQuantity: 1 }
        : defaultRecipe;
    const lines = [];
    if (recipe.baseId && Number(recipe.baseQuantity) > 0) {
        lines.push({ inventoryItemId: recipe.baseId, quantityPerUnit: Number(recipe.baseQuantity) });
    }
    if (Number(recipe.paperQuantity) > 0 && recipe.baseId !== "papel-a4") {
        lines.push({ inventoryItemId: "papel-a4", quantityPerUnit: Number(recipe.paperQuantity) });
    }
    return lines.filter(line => getInventoryItem(line.inventoryItemId));
}

function populateInventorySelectors() {
    const productSelect = document.getElementById("product-base-stock");
    const orderSelect = document.getElementById("order-inventory-base");
    const options = state.inventory.map(item => new Option(item.name, item.id));
    productSelect.replaceChildren(new Option("Selecciona un insumo...", ""), ...options);
    orderSelect.replaceChildren(new Option("Automático por producto", "auto"), ...state.inventory.map(item => new Option(item.name, item.id)));
}

function populateDesignProductSelect() {
    const select = document.getElementById("design-product");
    const selected = select.value;
    select.replaceChildren(new Option("Sin producto asociado", ""));
    state.products.forEach(product => select.add(new Option(product.nombre, String(product.id))));
    if (state.products.some(product => String(product.id) === selected)) select.value = selected;
}

function populateOrderDesignSelect() {
    const select = document.getElementById("order-design");
    const selected = select.value;
    select.replaceChildren(new Option("Sin diseño asociado", ""));
    state.designs.forEach(design => select.add(new Option(`${design.name} · ${design.category}`, String(design.id))));
    if (state.designs.some(design => String(design.id) === selected)) select.value = selected;
}

function populateManualOrderProducts() {
    const select = document.getElementById("order-product");
    const currentValue = select.value;
    select.replaceChildren(new Option("Seleccionar producto...", ""));
    state.products.forEach(product => {
        const option = new Option(`${product.nombre} · ${formatCurrency(product.precio)}`, String(product.id));
        select.add(option);
    });
    if (state.products.some(product => String(product.id) === currentValue)) select.value = currentValue;
    populateInventorySelectors();
    populateDesignProductSelect();
    populateOrderDesignSelect();
}

function openModal(modal, focusSelector) {
    if (!modal) return;
    modal._previousFocus = document.activeElement;
    state.lastFocusedElement = document.activeElement;
    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    modal.querySelector(focusSelector || "input,select,button")?.focus();
}

function closeModal(modal) {
    if (!modal) return;
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
    if (!document.querySelector(".admin-modal.is-open")) {
        document.body.style.overflow = "";
    }
    const targetFocus = modal._previousFocus?.isConnected ? modal._previousFocus : state.lastFocusedElement;
    if (targetFocus?.isConnected) targetFocus.focus();
}

function openProductForm(product = null) {
    productForm.reset();
    populateInventorySelectors();
    document.getElementById("product-id").value = product ? String(product.id) : "";
    document.getElementById("product-name").value = product?.nombre || "";
    document.getElementById("product-category").value = product?.categoria || "";
    document.getElementById("product-description").value = product?.descripcion || "";
    document.getElementById("product-price").value = product?.precio ?? "";
    document.getElementById("product-image-current").textContent = product?.imagen
        ? `Imagen actual: ${product.imagen}. Puedes reemplazarla.`
        : "En creación, la imagen es obligatoria.";
    clearUploadPreview("product");
    if (product?.imagen) {
        showExistingUploadPreview("product", product.imagen, product.imagen, "Imagen actual en catálogo");
    }
    document.getElementById("product-modal-title").textContent = product ? "Editar producto" : "Agregar producto";
    productSubmit.textContent = product ? "Guardar cambios" : "Guardar producto";
    productFormMessage.textContent = "";
    const recipe = product ? getProductRecipe(product) : getDefaultRecipe({});
    document.getElementById("product-base-stock").value = recipe.baseId || "";
    document.getElementById("product-base-quantity").value = String(recipe.baseQuantity ?? 1);
    document.getElementById("product-uses-paper").checked = Number(recipe.paperQuantity ?? 1) > 0;
    openModal(productModal, "#product-name");
}

function renderOrderModalItemsBreakdown(order) {
    const breakdown = document.getElementById("order-modal-items-breakdown");
    if (!breakdown) return;
    breakdown.replaceChildren();
    if (!order || !Array.isArray(order.items) || !order.items.length) {
        breakdown.hidden = true;
        return;
    }
    breakdown.hidden = false;

    const header = document.createElement("div");
    header.className = "order-modal-breakdown-header";
    const title = document.createElement("span");
    title.textContent = `Productos del pedido (${order.items.length})`;
    const code = document.createElement("span");
    code.textContent = `#${order.code}`;
    header.append(title, code);
    breakdown.appendChild(header);

    order.items.forEach(item => {
        const row = document.createElement("div");
        row.className = "order-modal-item";

        const info = document.createElement("div");
        info.className = "order-modal-item-info";

        const name = document.createElement("strong");
        name.textContent = `${item.quantity} x ${item.productName}`;

        const metaParts = [
            item.variant || "Estándar",
            item.color || "",
            item.printType || "",
            formatCurrency((item.quantity || 1) * (item.unitPrice || 0))
        ].filter(Boolean);
        const meta = document.createElement("small");
        meta.textContent = metaParts.join(" · ");

        info.append(name, meta);
        if (item.note) {
            const note = document.createElement("small");
            note.textContent = `Nota: ${item.note}`;
            info.appendChild(note);
        }
        row.appendChild(info);

        const refBox = createOrderItemReferenceBox(order, item, false);
        if (refBox) {
            row.appendChild(refBox);
        } else {
            const emptyRef = document.createElement("span");
            emptyRef.className = "order-modal-no-ref";
            emptyRef.textContent = "Sin diseño adjunto";
            row.appendChild(emptyRef);
        }

        breakdown.appendChild(row);
    });
}

function openManualOrderForm(mode = "order", selectedDesign = null, existingOrder = null, prefillClient = null) {
    manualOrderForm.reset();
    populateManualOrderProducts();
    state.orderMode = mode;
    state.editingOrderId = existingOrder?.id || null;
    document.getElementById("order-status").value = mode === "sale" ? "Entregado" : "Pendiente";
    document.getElementById("order-quantity").value = "1";
    document.getElementById("order-production-cost").value = "";
    document.getElementById("order-advance").value = "0";
    document.getElementById("order-advance").disabled = Boolean(existingOrder);
    document.getElementById("order-inventory-base").value = "auto";
    document.getElementById("order-design").value = selectedDesign ? String(selectedDesign.id) : "";
    document.getElementById("order-form-message").textContent = "";
    document.getElementById("order-modal-title").textContent = existingOrder
        ? "Editar pedido"
        : mode === "sale" ? "Registrar venta directa" : "Registrar pedido";
    manualOrderForm.querySelector('button[type="submit"]').textContent = existingOrder
        ? "Guardar cambios"
        : mode === "sale" ? "Registrar venta" : "Guardar pedido";
    document.getElementById("order-status").disabled = mode === "sale";
    clearUploadPreview("orderReference");
    renderOrderModalItemsBreakdown(existingOrder);
    if (!existingOrder && prefillClient) {
        document.getElementById("order-customer").value = prefillClient.name || "";
        document.getElementById("order-phone").value = prefillClient.phone || "";
    }
    if (existingOrder) {
        const item = existingOrder.items[0] || {};
        const hasCatalogProduct = Boolean(item.productId)
            && state.products.some(product => String(product.id) === String(item.productId));
        document.getElementById("order-customer").value = existingOrder.customer;
        document.getElementById("order-phone").value = existingOrder.phone;
        document.getElementById("order-product").value = hasCatalogProduct ? String(item.productId) : "";
        document.getElementById("order-product-custom").value = hasCatalogProduct ? "" : (item.productName || "");
        document.getElementById("order-variant").value = item.variant || "";
        document.getElementById("order-color").value = item.color || "";
        const printTypeSelect = document.getElementById("order-print-type");
        if (item.printType && [...printTypeSelect.options].some(option => option.value === item.printType)) {
            printTypeSelect.value = item.printType;
        }
        document.getElementById("order-quantity").value = String(item.quantity || 1);
        document.getElementById("order-design").value = item.designId || "";
        document.getElementById("order-total").value = existingOrder.total.toFixed(2);
        document.getElementById("order-production-cost").value = existingOrder.productionCost.toFixed(2);
        document.getElementById("order-advance").value = getPaidAmount(existingOrder).toFixed(2);
        const latestPayment = existingOrder.payments[existingOrder.payments.length - 1];
        document.getElementById("order-payment-method").value = latestPayment?.method || "Efectivo";
        document.getElementById("order-status").value = existingOrder.status;
        const existingBase = item.consumption?.[0]?.inventoryItemId;
        if (existingBase && state.inventory.some(entry => entry.id === existingBase)) {
            document.getElementById("order-inventory-base").value = existingBase;
        }
        document.getElementById("order-note").value = item.note || "";
        const existingRefImage = item.referenceImage || item.imagenReferencia || "";
        if (existingRefImage) {
            showExistingUploadPreview("orderReference", existingRefImage, "Referencia actual adjunta", "Puedes subir otra imagen para reemplazarla");
        }
    }
    const associatedProduct = selectedDesign && state.products.find(product => String(product.id) === String(selectedDesign.productId));
    if (associatedProduct) {
        document.getElementById("order-product").value = String(associatedProduct.id);
        updateManualOrderAmount();
    }
    updateOrderFinancialPreview();
    openModal(orderModal, !existingOrder && prefillClient ? "#order-product" : "#order-customer");
}

function openDesignPreview(design) {
    if (!design) return;
    const image = document.getElementById("design-preview-image");
    image.src = design.image;
    image.alt = design.name;
    document.getElementById("design-preview-name").textContent = design.name;
    document.getElementById("design-preview-category").textContent = design.category || "Sin categoría";
    document.getElementById("design-preview-product").textContent = design.productName || "Sin producto asociado";
    document.getElementById("design-preview-notes").textContent = design.notes || "Sin notas adicionales.";
    document.getElementById("design-preview-use").dataset.id = design.id;
    document.getElementById("design-preview-delete").dataset.id = design.id;
    openModal(designPreviewModal, "#design-preview-use");
}

function applySelectedDesignProduct() {
    const design = state.designs.find(item => String(item.id) === document.getElementById("order-design").value);
    if (!design?.productId) return;
    const product = state.products.find(item => String(item.id) === String(design.productId));
    if (!product) return;
    document.getElementById("order-product").value = String(product.id);
    updateManualOrderAmount();
}

function deleteDesign(id) {
    if (!window.confirm("¿Eliminar este diseño de la biblioteca?")) return;
    if (persistERPData({ designs: state.designs.filter(item => String(item.id) !== String(id)) })
        && designPreviewModal.classList.contains("is-open")) {
        closeModal(designPreviewModal);
    }
}

const MAX_UPLOAD_IMAGE_BYTES = 15 * 1024 * 1024;
const IMAGE_UPLOAD_PREVIEW_CONFIG = {
    product: {
        containerId: "product-image-preview",
        imgId: "product-image-preview-img",
        nameId: "product-image-preview-name",
        statsId: "product-image-stats",
        messageId: "product-form-message",
        allowSvg: false
    },
    orderReference: {
        containerId: "order-reference-preview",
        imgId: "order-reference-preview-img",
        nameId: "order-reference-preview-name",
        statsId: "order-reference-stats",
        messageId: "order-form-message",
        allowSvg: true
    },
    design: {
        containerId: "design-image-preview",
        imgId: "design-image-preview-img",
        nameId: "design-image-preview-name",
        statsId: "design-image-stats",
        messageId: "design-form-message",
        allowSvg: true
    }
};
const imageUploadPreviewState = {
    product: { sourceFile: null, optimizedFile: null, pendingPromise: null, previewUrl: "", existing: null, token: 0 },
    orderReference: { sourceFile: null, optimizedFile: null, pendingPromise: null, previewUrl: "", existing: null, token: 0 },
    design: { sourceFile: null, optimizedFile: null, pendingPromise: null, previewUrl: "", existing: null, token: 0 }
};

function formatBytes(bytes) {
    const size = Number(bytes);
    if (!Number.isFinite(size) || size < 0) return "0 B";
    if (size < 1024) return `${Math.round(size)} B`;
    if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function getImageFormatLabel(file) {
    const mime = String(file?.type || "").toLowerCase();
    if (mime === "image/jpeg" || mime === "image/jpg") return "JPG";
    if (mime === "image/png") return "PNG";
    if (mime === "image/webp") return "WebP";
    if (mime === "image/svg+xml") return "SVG";
    const extMatch = /\.([a-z0-9]+)$/i.exec(String(file?.name || ""));
    if (!extMatch) return "IMG";
    const ext = extMatch[1].toLowerCase();
    if (ext === "jpeg" || ext === "jpg") return "JPG";
    if (ext === "webp") return "WebP";
    return ext.toUpperCase();
}

function renameToWebpFilename(filename) {
    const raw = String(filename || "imagen").trim();
    const base = raw.replace(/^.*[\\/]/, "").replace(/\.[^.]+$/, "") || "imagen";
    return `${base}.webp`;
}

function isSvgFile(file) {
    return String(file?.type || "").toLowerCase() === "image/svg+xml"
        || /\.svg$/i.test(String(file?.name || ""));
}

function isSupportedRasterImage(file) {
    if (!file) return false;
    const mime = String(file.type || "").toLowerCase();
    if (/^image\/(jpeg|jpg|png|webp)$/.test(mime)) return true;
    return !mime && /\.(jpe?g|png|webp)$/i.test(String(file.name || ""));
}

function validateImageUploadFile(file, { allowSvg = false } = {}) {
    if (!file) {
        throw new Error("Selecciona un archivo de imagen.");
    }
    if (file.size > MAX_UPLOAD_IMAGE_BYTES) {
        throw new Error("La imagen supera el límite de 15 MB antes de optimizar.");
    }
    if (isSupportedRasterImage(file) || (allowSvg && isSvgFile(file))) {
        return;
    }
    throw new Error(allowSvg
        ? "Selecciona una imagen JPG, PNG, WebP o SVG."
        : "Selecciona una imagen JPG, PNG o WebP.");
}

async function optimizarImagenAWebP(file, { maxWidth = 1200, quality = 0.84 } = {}) {
    if (!file) {
        throw new Error("No se proporcionó ningún archivo de imagen.");
    }
    if (isSvgFile(file) || !isSupportedRasterImage(file)) {
        return file;
    }

    const objectUrl = URL.createObjectURL(file);
    try {
        const image = await new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error("El archivo seleccionado no es una imagen válida."));
            img.src = objectUrl;
        });

        const naturalWidth = image.naturalWidth || image.width;
        const naturalHeight = image.naturalHeight || image.height;
        if (!naturalWidth || !naturalHeight) {
            return file;
        }

        const scale = naturalWidth > maxWidth ? maxWidth / naturalWidth : 1;
        const targetWidth = Math.max(1, Math.round(naturalWidth * scale));
        const targetHeight = Math.max(1, Math.round(naturalHeight * scale));

        const canvas = document.createElement("canvas");
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const context = canvas.getContext("2d");
        if (!context || typeof canvas.toBlob !== "function") {
            return file;
        }
        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = "high";
        context.drawImage(image, 0, 0, targetWidth, targetHeight);

        const webpBlob = await new Promise(resolve => {
            try {
                canvas.toBlob(blob => resolve(blob), "image/webp", quality);
            } catch {
                resolve(null);
            }
        });

        if (!webpBlob || webpBlob.type !== "image/webp") {
            return file;
        }

        const wasAlreadyWebp = String(file.type || "").toLowerCase() === "image/webp"
            || /\.webp$/i.test(String(file.name || ""));
        if (wasAlreadyWebp && scale === 1 && webpBlob.size >= file.size) {
            return file;
        }

        const webpName = renameToWebpFilename(file.name);
        if (typeof File === "function") {
            return new File([webpBlob], webpName, {
                type: "image/webp",
                lastModified: Date.now()
            });
        }
        webpBlob.name = webpName;
        return webpBlob;
    } finally {
        URL.revokeObjectURL(objectUrl);
    }
}

function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("No se pudo leer el archivo de imagen."));
        reader.onload = () => resolve(String(reader.result || ""));
        reader.readAsDataURL(file);
    });
}

function formatOptimizationBadge(originalFile, optimizedFile) {
    const beforeLabel = `${getImageFormatLabel(originalFile)} ${formatBytes(originalFile.size)}`;
    if (optimizedFile === originalFile) {
        return `${beforeLabel} (original conservado)`;
    }
    const afterLabel = `${getImageFormatLabel(optimizedFile)} ${formatBytes(optimizedFile.size)}`;
    return `${beforeLabel} → ${afterLabel}`;
}

function revokePreviewObjectUrl(entry) {
    if (entry?.previewUrl) {
        URL.revokeObjectURL(entry.previewUrl);
        entry.previewUrl = "";
    }
}

function clearUploadPreview(key) {
    const config = IMAGE_UPLOAD_PREVIEW_CONFIG[key];
    const entry = imageUploadPreviewState[key];
    if (!config || !entry) return;
    entry.token += 1;
    entry.sourceFile = null;
    entry.optimizedFile = null;
    entry.pendingPromise = null;
    entry.existing = null;
    revokePreviewObjectUrl(entry);
    const container = document.getElementById(config.containerId);
    const img = document.getElementById(config.imgId);
    const nameEl = document.getElementById(config.nameId);
    const statsEl = document.getElementById(config.statsId);
    if (container) container.hidden = true;
    if (img) img.removeAttribute("src");
    if (nameEl) nameEl.textContent = "";
    if (statsEl) {
        statsEl.textContent = "";
        statsEl.classList.remove("is-pending", "is-error");
    }
}

function showExistingUploadPreview(key, imageSource, label, statsText) {
    const config = IMAGE_UPLOAD_PREVIEW_CONFIG[key];
    const entry = imageUploadPreviewState[key];
    if (!config || !entry || !imageSource) return;
    entry.existing = { imageSource, label, statsText };
    const container = document.getElementById(config.containerId);
    const img = document.getElementById(config.imgId);
    const nameEl = document.getElementById(config.nameId);
    const statsEl = document.getElementById(config.statsId);
    if (!container || !img || !nameEl || !statsEl) return;
    setImage(img, imageSource, label || "Vista previa");
    nameEl.textContent = label || "Imagen actual";
    statsEl.textContent = statsText || "";
    statsEl.classList.remove("is-pending", "is-error");
    container.hidden = false;
}

async function handleImageInputPreview(key, file) {
    const config = IMAGE_UPLOAD_PREVIEW_CONFIG[key];
    const entry = imageUploadPreviewState[key];
    if (!config || !entry) return;

    const container = document.getElementById(config.containerId);
    const img = document.getElementById(config.imgId);
    const nameEl = document.getElementById(config.nameId);
    const statsEl = document.getElementById(config.statsId);
    const formMessage = document.getElementById(config.messageId);

    entry.token += 1;
    const currentToken = entry.token;
    entry.sourceFile = null;
    entry.optimizedFile = null;
    entry.pendingPromise = null;
    revokePreviewObjectUrl(entry);

    if (!file) {
        if (entry.existing) {
            showExistingUploadPreview(key, entry.existing.imageSource, entry.existing.label, entry.existing.statsText);
        } else if (container) {
            container.hidden = true;
        }
        return;
    }

    if (formMessage) formMessage.textContent = "";
    try {
        validateImageUploadFile(file, { allowSvg: config.allowSvg });
    } catch (error) {
        if (container && nameEl && statsEl && img) {
            img.removeAttribute("src");
            nameEl.textContent = file.name || "Archivo no válido";
            statsEl.textContent = error.message;
            statsEl.classList.remove("is-pending");
            statsEl.classList.add("is-error");
            container.hidden = false;
        }
        if (formMessage) formMessage.textContent = error.message;
        return;
    }

    if (container && nameEl && statsEl) {
        nameEl.textContent = file.name || "Imagen seleccionada";
        statsEl.textContent = "Optimizando a WebP...";
        statsEl.classList.remove("is-error");
        statsEl.classList.add("is-pending");
        container.hidden = false;
    }

    entry.sourceFile = file;
    const optimizationPromise = optimizarImagenAWebP(file, { maxWidth: 1200, quality: 0.84 });
    entry.pendingPromise = optimizationPromise;

    try {
        const optimizedFile = await optimizationPromise;
        if (entry.token !== currentToken) return;
        entry.optimizedFile = optimizedFile;
        const previewUrl = URL.createObjectURL(optimizedFile);
        entry.previewUrl = previewUrl;
        if (img) {
            img.src = previewUrl;
            img.alt = optimizedFile.name || "Vista previa optimizada";
        }
        if (nameEl) nameEl.textContent = optimizedFile.name || file.name;
        if (statsEl) {
            statsEl.textContent = formatOptimizationBadge(file, optimizedFile);
            statsEl.classList.remove("is-pending", "is-error");
        }
    } catch (error) {
        if (entry.token !== currentToken) return;
        entry.sourceFile = null;
        entry.optimizedFile = null;
        entry.pendingPromise = null;
        if (statsEl) {
            statsEl.textContent = error.message || "No se pudo optimizar la imagen.";
            statsEl.classList.remove("is-pending");
            statsEl.classList.add("is-error");
        }
        if (formMessage) formMessage.textContent = error.message || "No se pudo procesar la imagen.";
    }
}

async function getOptimizedInputFile(key, file) {
    const config = IMAGE_UPLOAD_PREVIEW_CONFIG[key];
    const entry = imageUploadPreviewState[key];
    validateImageUploadFile(file, { allowSvg: config?.allowSvg === true });
    if (entry && entry.sourceFile === file) {
        if (entry.optimizedFile) return entry.optimizedFile;
        if (entry.pendingPromise) return entry.pendingPromise;
    }
    return optimizarImagenAWebP(file, { maxWidth: 1200, quality: 0.84 });
}

async function uploadProductImage(file, { alreadyOptimized = false } = {}) {
    const fileToUpload = alreadyOptimized ? file : await optimizarImagenAWebP(file, { maxWidth: 1200, quality: 0.84 });
    const formData = new FormData();
    formData.append("imagen", fileToUpload, fileToUpload.name || "imagen.webp");
    const response = await fetchAdmin("/api/productos/imagen", {
        method: "POST",
        body: formData
    });
    if (!response.ok) {
        let serverMessage = "";
        try {
            const payload = await response.json();
            serverMessage = payload?.message || "";
        } catch {
            // Ignora cuerpos de error sin JSON
        }
        throw new Error(serverMessage || `No se pudo subir la imagen (${response.status}).`);
    }
    return response.text();
}

async function submitProduct(event) {
    event.preventDefault();
    const id = document.getElementById("product-id").value;
    const existing = id ? state.products.find(product => String(product.id) === id) : null;
    const file = document.getElementById("product-image").files[0];
    productSubmit.disabled = true;
    productFormMessage.textContent = "";

    try {
        let image = existing?.imagen || "";
        if (file) {
            const optimizedFile = await getOptimizedInputFile("product", file);
            image = await uploadProductImage(optimizedFile, { alreadyOptimized: true });
        }
        if (!existing && !image) {
            productFormMessage.textContent = "Selecciona una imagen para el nuevo producto.";
            return;
        }
        const product = {
            nombre: document.getElementById("product-name").value.trim(),
            categoria: document.getElementById("product-category").value,
            descripcion: document.getElementById("product-description").value.trim(),
            precio: Number(document.getElementById("product-price").value),
            imagen: image,
            activo: existing ? existing.activo === true : true
        };
        const path = existing ? `/api/productos/${encodeURIComponent(id)}` : "/api/productos";
        const response = await fetchAdmin(path, {
            method: existing ? "PUT" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(product)
        });
        if (!response.ok) throw new Error(`No se pudo guardar el producto (${response.status}).`);
        const savedProduct = await response.json();
        const recipeBase = document.getElementById("product-base-stock").value;
        const recipeQuantity = Number(document.getElementById("product-base-quantity").value);
        const recipes = { ...state.productRecipes };
        recipes[String(savedProduct.id || id)] = {
            baseId: recipeBase,
            baseQuantity: Number.isFinite(recipeQuantity) ? Math.max(0, recipeQuantity) : 1,
            paperQuantity: document.getElementById("product-uses-paper").checked ? 1 : 0
        };
        if (!persistERPData({ productRecipes: recipes })) return;
        clearUploadPreview("product");
        closeModal(productModal);
        await loadProducts();
    } catch (error) {
        console.error("No se pudo guardar el producto.", error);
        productFormMessage.textContent = error.message || "Ocurrió un error al guardar el producto.";
    } finally {
        productSubmit.disabled = false;
    }
}

async function changeProductStatus(product) {
    const nextStatus = product.activo !== true;
    try {
        const response = await fetchAdmin(`/api/productos/${encodeURIComponent(product.id)}/estado`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ activo: nextStatus })
        });
        if (!response.ok) throw new Error(`No se pudo actualizar el estado (${response.status}).`);
        await loadProducts();
    } catch (error) {
        console.error("No se pudo cambiar el estado del producto.", error);
        alert(error.message || "No se pudo cambiar el estado del producto.");
    }
}

async function deleteProduct(product) {
    if (!window.confirm(`¿Eliminar "${product.nombre}" del catálogo?`)) return;
    try {
        const response = await fetchAdmin(`/api/productos/${encodeURIComponent(product.id)}`, { method: "DELETE" });
        if (!response.ok) throw new Error(`No se pudo eliminar el producto (${response.status}).`);
        await loadProducts();
    } catch (error) {
        console.error("No se pudo eliminar el producto.", error);
        alert(error.message || "No se pudo eliminar el producto.");
    }
}

function calculateConsumption(order) {
    const totals = new Map();
    order.items.forEach(item => {
        const recipe = item.consumption.length ? item.consumption : getItemConsumption(item);
        recipe.forEach(line => {
            totals.set(line.inventoryItemId, (totals.get(line.inventoryItemId) || 0) + line.quantityPerUnit * item.quantity);
        });
    });
    return [...totals.entries()].map(([inventoryItemId, quantity]) => ({ inventoryItemId, quantity }));
}

function deductOrderStock(order, inventory = state.inventory, movements = state.movements) {
    if (order.stockDescontado) return { order, inventory, movements };
    const required = calculateConsumption(order);
    for (const line of required) {
        const item = inventory.find(entry => entry.id === line.inventoryItemId);
        if (!item) return { error: `No existe el insumo ${line.inventoryItemId} en Inventario.` };
        if (item.stock < line.quantity) {
            return { error: `Stock insuficiente de "${item.name}". Disponible: ${item.stock}; requerido: ${line.quantity}. Actualiza Inventario antes de continuar.` };
        }
    }
    const nextInventory = inventory.map(item => {
        const line = required.find(entry => entry.inventoryItemId === item.id);
        return line ? { ...item, stock: Number((item.stock - line.quantity).toFixed(2)) } : item;
    });
    const updatedOrder = { ...order, stockDescontado: true, stockRestituido: false, stockConsumption: required };
    const movement = {
        id: createOrderId(),
        orderId: order.id,
        orderCode: order.code,
        type: "descuento",
        createdAt: new Date().toISOString(),
        lines: required
    };
    return { order: updatedOrder, inventory: nextInventory, movements: [movement, ...movements] };
}

function restoreOrderStock(order, inventory = state.inventory, movements = state.movements, movementType = "restitución por cancelación") {
    if (!order.stockDescontado || order.stockRestituido) return { order, inventory, movements };
    const restored = Array.isArray(order.stockConsumption) ? order.stockConsumption : calculateConsumption(order);
    const nextInventory = inventory.map(item => {
        const line = restored.find(entry => entry.inventoryItemId === item.id);
        return line ? { ...item, stock: Number((item.stock + line.quantity).toFixed(2)) } : item;
    });
    const updatedOrder = { ...order, stockRestituido: true };
    const movement = {
        id: createOrderId(),
        orderId: order.id,
        orderCode: order.code,
        type: movementType,
        createdAt: new Date().toISOString(),
        lines: restored
    };
    return { order: updatedOrder, inventory: nextInventory, movements: [movement, ...movements] };
}

async function restoreCancelledOrderStock(syncToServer = false) {
    const prevInventory = state.inventory;
    const prevMovements = state.movements;
    let inventory = state.inventory;
    let movements = state.movements;
    let restoredAny = false;
    const restoredOrders = [];
    const orders = state.orders.map(order => {
        if (!isCancelled(order) || !order.stockDescontado || order.stockRestituido) return order;
        const result = restoreOrderStock(order, inventory, movements);
        inventory = result.inventory;
        movements = result.movements;
        restoredAny = true;
        restoredOrders.push(result.order);
        return result.order;
    });
    if (restoredAny) {
        persistERPData({ orders, inventory, movements });
        if (syncToServer) {
            await syncInventoryAndNewMovements(prevInventory, inventory, prevMovements, movements, { silent: true });
            await Promise.all(restoredOrders.map(order => saveOrderToServer(order).catch(() => null)));
        }
    }
}

async function submitManualOrder(event) {
    event.preventDefault();
    const existingOrder = state.editingOrderId
        ? state.orders.find(order => order.id === state.editingOrderId)
        : null;
    const customer = document.getElementById("order-customer").value.trim();
    const phone = document.getElementById("order-phone").value.trim();
    const productId = document.getElementById("order-product").value;
    const customProductName = document.getElementById("order-product-custom").value.trim();
    const product = state.products.find(item => String(item.id) === productId);
    const design = state.designs.find(item => String(item.id) === document.getElementById("order-design").value);
    const message = document.getElementById("order-form-message");
    if (!product && !customProductName) {
        message.textContent = "Selecciona un producto o describe el producto especial.";
        return;
    }

    const quantity = Number(document.getElementById("order-quantity").value);
    if (!Number.isInteger(quantity) || quantity < 1) {
        message.textContent = "La cantidad debe ser un número entero mayor que cero.";
        return;
    }
    const total = Number(document.getElementById("order-total").value);
    if (!Number.isFinite(total) || total < 0) {
        message.textContent = "Ingresa un precio total válido.";
        return;
    }
    const existingPayments = existingOrder ? getPaidAmount(existingOrder) : 0;
    if (existingPayments > total) {
        message.textContent = "El total no puede ser menor que los pagos ya registrados.";
        return;
    }
    const productionCostInput = document.getElementById("order-production-cost");
    const productionCost = productionCostInput.value.trim() === ""
        ? getEstimatedProductionCost(total)
        : Number(productionCostInput.value);
    const advance = Number(document.getElementById("order-advance").value);
    if (!Number.isFinite(productionCost) || productionCost < 0
        || (!existingOrder && (!Number.isFinite(advance) || advance < 0 || advance > total))) {
        message.textContent = "Verifica el costo y el adelanto; el adelanto no puede superar el precio total.";
        return;
    }
    if (productionCost > total
        && !window.confirm("El costo de producción supera el precio total y generará una pérdida. ¿Deseas guardar este pedido?")) {
        return;
    }
    const existingItem = existingOrder?.items[0] || null;
    let referenceImage = existingItem?.referenceImage || existingItem?.imagenReferencia || "";
    const referenceFile = document.getElementById("order-reference-image").files[0];
    if (referenceFile) {
        try {
            const optimizedReference = await getOptimizedInputFile("orderReference", referenceFile);
            referenceImage = await fileToDataUrl(optimizedReference);
        } catch (error) {
            message.textContent = error.message || "No se pudo leer la imagen de referencia.";
            return;
        }
    }
    const now = new Date();
    const selectedBase = document.getElementById("order-inventory-base").value;
    const existingBase = existingItem?.consumption?.[0]?.inventoryItemId || "auto";
    const consumption = existingOrder
        && existingItem?.productId === (product ? String(product.id) : "")
        && selectedBase === existingBase
        ? existingItem.consumption
        : getItemConsumption({
            productId: product ? String(product.id) : "",
            productName: product?.nombre || customProductName,
            category: product?.categoria || design?.category || "",
            variant: document.getElementById("order-variant").value.trim(),
            color: document.getElementById("order-color").value.trim()
        }, selectedBase);
    const preservedItems = (existingOrder?.items.slice(1) || []).map(preserved => ({
        ...preserved,
        image: preserved.image || preserved.imagen || "",
        referenceImage: preserved.referenceImage || preserved.imagenReferencia || ""
    }));
    const preservedItemsTotal = preservedItems.reduce((sum, entry) => sum + entry.quantity * entry.unitPrice, 0);
    if (total < preservedItemsTotal) {
        message.textContent = "El total no puede ser menor que el importe de los otros productos del pedido.";
        return;
    }
    const isSameCatalogProduct = Boolean(
        existingItem
        && product
        && String(existingItem.productId || "") === String(product.id)
    );
    const itemImage = isSameCatalogProduct
        ? (existingItem.image || existingItem.imagen || product.imagen || design?.image || "")
        : (product?.imagen || existingItem?.image || existingItem?.imagen || design?.image || "");
    const item = {
        productId: product
            ? String(product.id)
            : (existingItem && customProductName === existingItem.productName ? (existingItem.productId || "") : ""),
        productName: product?.nombre || customProductName,
        category: product?.categoria || design?.category || existingItem?.category || "",
        variant: document.getElementById("order-variant").value.trim() || "Estándar",
        color: document.getElementById("order-color").value.trim(),
        printType: document.getElementById("order-print-type").value,
        note: document.getElementById("order-note").value.trim(),
        designName: design?.name || existingItem?.designName || "",
        designId: design ? String(design.id) : existingItem?.designId || "",
        quantity,
        unitPrice: Number(((total - preservedItemsTotal) / quantity).toFixed(2)),
        image: itemImage,
        referenceImage,
        consumption
    };
    const status = state.orderMode === "sale" ? "Entregado" : document.getElementById("order-status").value;
    const order = {
        ...(existingOrder || {}),
        id: existingOrder?.id || createOrderId(),
        code: existingOrder?.code || createOrderCode(),
        customer,
        phone,
        items: [item, ...preservedItems],
        total: Number(total.toFixed(2)),
        productionCost: Number(productionCost.toFixed(2)),
        costRecorded: true,
        payments: existingOrder ? existingOrder.payments : advance > 0 ? [{
            amount: Number(advance.toFixed(2)),
            method: document.getElementById("order-payment-method").value,
            createdAt: now.toISOString()
        }] : [],
        kind: existingOrder?.kind || (state.orderMode === "sale" ? "sale" : "order"),
        status,
        stockDescontado: existingOrder?.stockDescontado || false,
        stockRestituido: existingOrder?.stockRestituido || false,
        stockConsumption: existingOrder?.stockConsumption || [],
        recognizedAt: existingOrder?.recognizedAt || (
            state.orderMode === "sale" || status === "Entregado" || advance > 0
                ? now.toISOString()
                : ""
        ),
        createdAt: existingOrder?.createdAt || now.toISOString(),
        source: existingOrder?.source || (state.orderMode === "sale" ? "Venta directa" : "WhatsApp · Registro manual")
    };
    let nextInventory = state.inventory;
    let nextMovements = state.movements;
    let savedOrder = order;
    if (existingOrder?.stockDescontado && !existingOrder.stockRestituido) {
        const result = restoreOrderStock(
            existingOrder,
            nextInventory,
            nextMovements,
            status === "Cancelado" ? undefined : "restitución por edición del pedido"
        );
        nextInventory = result.inventory;
        nextMovements = result.movements;
        savedOrder = {
            ...order,
            stockDescontado: false,
            stockRestituido: false,
            stockConsumption: []
        };
    } else if (existingOrder && !isCancelled(status)) {
        savedOrder = {
            ...order,
            stockDescontado: false,
            stockRestituido: false,
            stockConsumption: []
        };
    }
    if (status === "Cancelado") {
        const result = restoreOrderStock(savedOrder, nextInventory, nextMovements);
        savedOrder = result.order;
        nextInventory = result.inventory;
        nextMovements = result.movements;
    } else if (["Producción", "Entregado"].includes(status)
        || (status === "Terminado" && existingOrder?.stockDescontado && !existingOrder.stockRestituido)) {
        const result = deductOrderStock(savedOrder, nextInventory, nextMovements);
        if (result.error) {
            message.textContent = result.error;
            return;
        }
        savedOrder = result.order;
        nextInventory = result.inventory;
        nextMovements = result.movements;
    }
    const prevInventory = state.inventory;
    const prevMovements = state.movements;
    const nextOrders = existingOrder
        ? state.orders.map(order => order.id === existingOrder.id ? savedOrder : order)
        : [savedOrder, ...state.orders];
    persistERPData({ orders: nextOrders, inventory: nextInventory, movements: nextMovements });
    await Promise.all([
        syncOrderToServer(savedOrder),
        syncInventoryAndNewMovements(prevInventory, nextInventory, prevMovements, nextMovements)
    ]);
    state.editingOrderId = null;
    clearUploadPreview("orderReference");
    closeModal(orderModal);
    manualOrderForm.reset();
    setActiveView(state.orderMode === "sale" ? "sales" : "orders");
}

function updateOrderStatus(orderId, status) {
    if (!ORDER_STATUSES.includes(status)) return;
    const current = state.orders.find(order => order.id === orderId);
    if (!current) return;
    let updated = { ...current, status };
    if (isCancelled(current) && status !== "Cancelado") {
        updated = {
            ...updated,
            stockDescontado: false,
            stockRestituido: false,
            stockConsumption: []
        };
    }
    if (status === "Entregado" && !updated.recognizedAt) {
        updated.recognizedAt = current.payments.length
            ? getFinancialDate(current).toISOString()
            : new Date().toISOString();
    }
    let nextInventory = state.inventory;
    let nextMovements = state.movements;

    if (status === "Cancelado") {
        const result = restoreOrderStock(updated);
        if (result.error) {
            alert(result.error);
            return;
        }
        updated = result.order;
        nextInventory = result.inventory;
        nextMovements = result.movements;
    } else if (["Producción", "Entregado"].includes(status) && !updated.stockDescontado) {
        const result = deductOrderStock(updated);
        if (result.error) {
            alert(result.error);
            renderOrders();
            return;
        }
        updated = result.order;
        nextInventory = result.inventory;
        nextMovements = result.movements;
    }

    const prevInventory = state.inventory;
    const prevMovements = state.movements;
    const nextOrders = state.orders.map(order => order.id === orderId ? updated : order);
    persistERPData({ orders: nextOrders, inventory: nextInventory, movements: nextMovements });
    syncOrderToServer(updated);
    syncInventoryAndNewMovements(prevInventory, nextInventory, prevMovements, nextMovements);
}

function updateManualOrderAmount() {
    const product = state.products.find(item => String(item.id) === document.getElementById("order-product").value);
    const quantity = Math.max(1, Number(document.getElementById("order-quantity").value) || 1);
    if (product) document.getElementById("order-total").value = (Number(product.precio || 0) * quantity).toFixed(2);
    const customName = document.getElementById("order-product-custom").value.trim();
    const item = product || { nombre: customName };
    const recipe = product ? getProductRecipe(product) : getDefaultRecipe(item);
    const baseSelect = document.getElementById("order-inventory-base");
    if (baseSelect.value === "auto") baseSelect.dataset.autoBase = recipe.baseId;
    updateOrderFinancialPreview();
}

function openInventoryForm(item = null) {
    inventoryForm.reset();
    document.getElementById("inventory-id").value = item?.id || "";
    document.getElementById("inventory-name").value = item?.name || "";
    document.getElementById("inventory-stock").value = String(item?.stock ?? 0);
    document.getElementById("inventory-minimum").value = String(item?.minimum ?? state.settings.lowStockThreshold);
    document.getElementById("inventory-modal-title").textContent = item ? "Actualizar insumo" : "Agregar insumo";
    document.getElementById("inventory-form-message").textContent = "";
    openModal(inventoryModal, "#inventory-name");
}

async function submitInventory(event) {
    event.preventDefault();
    const id = document.getElementById("inventory-id").value || `custom-${Date.now()}`;
    const name = document.getElementById("inventory-name").value.trim();
    const stock = Number(document.getElementById("inventory-stock").value);
    const minimum = Number(document.getElementById("inventory-minimum").value);
    const message = document.getElementById("inventory-form-message");
    if (!name || !Number.isFinite(stock) || stock < 0 || !Number.isFinite(minimum) || minimum < 0) {
        message.textContent = "Ingresa un nombre y cantidades válidas, sin valores negativos.";
        return;
    }
    const existing = state.inventory.find(item => item.id === id);
    const item = { id, name, stock, minimum, isDefault: existing?.isDefault === true };
    const inventory = existing
        ? state.inventory.map(entry => entry.id === id ? item : entry)
        : [...state.inventory, item];
    if (!persistERPData({ inventory })) return;
    closeModal(inventoryModal);
    populateInventorySelectors();
    await saveInventoryItemToServer(item);
}

function openPaymentForm(order) {
    paymentForm.reset();
    document.getElementById("payment-order-id").value = order.id;
    document.getElementById("payment-balance").textContent = `Saldo pendiente: ${formatCurrency(getReceivable(order))}`;
    document.getElementById("payment-amount").max = String(getReceivable(order));
    document.getElementById("payment-form-message").textContent = "";
    openModal(paymentModal, "#payment-amount");
}

function submitPayment(event) {
    event.preventDefault();
    const orderId = document.getElementById("payment-order-id").value;
    const amount = Number(document.getElementById("payment-amount").value);
    const order = state.orders.find(item => item.id === orderId);
    const message = document.getElementById("payment-form-message");
    if (!order || !Number.isFinite(amount) || amount <= 0 || amount > getReceivable(order)) {
        message.textContent = "El abono debe ser mayor que cero y no superar el saldo pendiente.";
        return;
    }
    const payment = {
        amount: Number(amount.toFixed(2)),
        method: document.getElementById("payment-method").value,
        createdAt: new Date().toISOString()
    };
    const recognizedAt = order.recognizedAt
        || (order.kind === "sale" || order.status === "Entregado" || order.payments.length
            ? getFinancialDate(order).toISOString()
            : payment.createdAt);
    const orders = state.orders.map(item => item.id === orderId
        ? { ...item, payments: [...item.payments, payment], recognizedAt }
        : item);
    persistOrders(orders);
    syncOrderToServer(orders.find(item => item.id === orderId));
    closeModal(paymentModal);
}

function openCostForm(order) {
    costForm.reset();
    document.getElementById("cost-order-id").value = order.id;
    document.getElementById("cost-order-label").textContent = `Pedido #${order.code} · ${order.customer}`;
    document.getElementById("cost-amount").value = order.costRecorded ? String(order.productionCost) : "";
    document.getElementById("cost-form-message").textContent = "";
    openModal(costModal, "#cost-amount");
}

function submitCost(event) {
    event.preventDefault();
    const id = document.getElementById("cost-order-id").value;
    const amount = Number(document.getElementById("cost-amount").value);
    const message = document.getElementById("cost-form-message");
    if (!Number.isFinite(amount) || amount < 0) {
        message.textContent = "Ingresa un costo válido, igual o mayor que cero.";
        return;
    }
    const orders = state.orders.map(order => order.id === id
        ? { ...order, productionCost: Number(amount.toFixed(2)), costRecorded: true }
        : order);
    persistOrders(orders);
    syncOrderToServer(orders.find(order => order.id === id));
    closeModal(costModal);
}

function openDesignForm() {
    designForm.reset();
    clearUploadPreview("design");
    populateDesignProductSelect();
    document.getElementById("design-form-message").textContent = "";
    openModal(designModal, "#design-name");
}

function openExpenseForm() {
    expenseForm.reset();
    document.getElementById("expense-date").value = new Date().toISOString().slice(0, 10);
    document.getElementById("expense-form-message").textContent = "";
    openModal(expenseModal, "#expense-description");
}

async function submitExpense(event) {
    event.preventDefault();
    const description = document.getElementById("expense-description").value.trim();
    const amount = Number(document.getElementById("expense-amount").value);
    const date = document.getElementById("expense-date").value;
    const message = document.getElementById("expense-form-message");
    if (!description || !Number.isFinite(amount) || amount <= 0 || !date) {
        message.textContent = "Ingresa un concepto, monto y fecha válidos.";
        return;
    }
    const expense = {
        id: createOrderId(),
        description,
        amount: Number(amount.toFixed(2)),
        createdAt: new Date(`${date}T12:00:00`).toISOString(),
        testData: false
    };
    if (!persistERPData({ expenses: [expense, ...state.expenses] })) return;
    closeModal(expenseModal);
    await saveExpenseToServer(expense);
}

async function readResizedImage(file) {
    validateImageUploadFile(file, { allowSvg: true });
    const optimizedFile = await optimizarImagenAWebP(file, { maxWidth: 1200, quality: 0.84 });
    return fileToDataUrl(optimizedFile);
}

async function submitDesign(event) {
    event.preventDefault();
    const message = document.getElementById("design-form-message");
    message.textContent = "";
    try {
        const file = document.getElementById("design-image").files[0];
        const optimizedFile = await getOptimizedInputFile("design", file);
        const image = await fileToDataUrl(optimizedFile);
        const product = state.products.find(item => String(item.id) === document.getElementById("design-product").value);
        const design = {
            id: createOrderId(),
            name: document.getElementById("design-name").value.trim(),
            category: document.getElementById("design-category").value.trim(),
            productId: product ? String(product.id) : "",
            productName: product?.nombre || "",
            image,
            notes: document.getElementById("design-notes").value.trim(),
            createdAt: new Date().toISOString()
        };
        if (!persistERPData({ designs: [design, ...state.designs] })) return;
        clearUploadPreview("design");
        closeModal(designModal);
        designForm.reset();
    } catch (error) {
        message.textContent = error.message || "No se pudo guardar el diseño.";
    }
}

function saveSettings(event) {
    event.preventDefault();
    const settings = {
        businessName: document.getElementById("setting-business-name").value.trim(),
        legalId: document.getElementById("setting-legal-id").value.trim(),
        whatsapp: document.getElementById("setting-whatsapp").value.trim(),
        receiptMessage: document.getElementById("setting-receipt-message").value.trim(),
        lowStockThreshold: Number(document.getElementById("setting-low-stock").value)
    };
    const message = document.getElementById("settings-form-message");
    if (!settings.businessName || !Number.isFinite(settings.lowStockThreshold) || settings.lowStockThreshold < 0) {
        message.textContent = "Ingresa un nombre comercial y un umbral válido.";
        return;
    }
    const previousSettings = state.settings;
    try {
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
        state.settings = settings;
        const updatedDefaults = [];
        const inventory = state.inventory.map(item => {
            if (!item.isDefault) return item;
            const updated = { ...item, minimum: settings.lowStockThreshold };
            updatedDefaults.push(updated);
            return updated;
        });
        if (!persistERPData({ inventory })) {
            state.settings = previousSettings;
            localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(previousSettings));
            message.textContent = "No se pudo guardar la configuración y el umbral.";
            renderSettings();
            return;
        }
        message.textContent = "Configuración guardada.";
        if (updatedDefaults.length) syncInventoryItemsToServer(updatedDefaults);
    } catch (error) {
        state.settings = previousSettings;
        console.error("No se pudo guardar la configuración local.", error);
        message.textContent = "No se pudo guardar la configuración en este navegador.";
    }
}

async function loadActiveSession() {
    try {
        const response = await fetchAdmin("/api/auth/session");
        if (!response.ok) throw new Error(`El backend respondió (${response.status}).`);
        const session = await response.json();
        if (session.authenticated !== true || !session.username) {
            throw new Error("El backend no confirmó una cuenta administrativa activa.");
        }
        const username = String(session.username);
        document.getElementById("active-admin-name").textContent = username;
        document.getElementById("active-admin-role").textContent = "Administrador";
        document.getElementById("account-session-name").textContent = `${username} · Administrador autenticado`;
    } catch (error) {
        console.error("No se pudo consultar la cuenta administrativa activa.", error);
        document.getElementById("active-admin-role").textContent = "Sesión no verificada";
        document.getElementById("account-session-name").textContent = "No se pudo verificar la sesión con el backend.";
    }
}

function exportBackup() {
    const backup = {
        exportedAt: new Date().toISOString(),
        orders: state.orders,
        inventory: state.inventory,
        productRecipes: state.productRecipes,
        designs: state.designs,
        expenses: state.expenses,
        movements: state.movements,
        settings: state.settings
    };
    const file = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = `subli-inca-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function restoreBackup(event) {
    const file = event.target.files?.[0];
    const message = document.getElementById("backup-message");
    if (!file) return;
    message.textContent = "";
    try {
        const backup = JSON.parse(await file.text());
        if (!backup || typeof backup !== "object" || Array.isArray(backup)
            || !Array.isArray(backup.orders) || !Array.isArray(backup.inventory)
            || !Array.isArray(backup.designs) || !Array.isArray(backup.expenses)
            || !Array.isArray(backup.movements)
            || !backup.settings || typeof backup.settings !== "object" || Array.isArray(backup.settings)) {
            throw new Error("El archivo no contiene un respaldo SUBLI-INCA válido.");
        }
        const restoredThreshold = Number(backup.settings.lowStockThreshold);
        const settings = {
            ...DEFAULT_SETTINGS,
            ...backup.settings,
            lowStockThreshold: Number.isFinite(restoredThreshold)
                ? Math.max(0, restoredThreshold)
                : DEFAULT_SETTINGS.lowStockThreshold
        };
        if (typeof settings.businessName !== "string" || !settings.businessName.trim()) {
            throw new Error("El respaldo contiene una configuración inválida.");
        }
        if (!window.confirm("Se reemplazarán los pedidos, pagos, gastos, inventario, diseños y configuración de este navegador. ¿Continuar?")) return;

        const previousSettings = localStorage.getItem(SETTINGS_STORAGE_KEY);
        state.settings = settings;
        try {
            localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
            const saved = persistERPData({
                orders: backup.orders.map(normalizeOrder).filter(Boolean),
                inventory: normalizeInventory(backup.inventory),
                productRecipes: backup.productRecipes && typeof backup.productRecipes === "object" && !Array.isArray(backup.productRecipes)
                    ? backup.productRecipes
                    : {},
                designs: backup.designs,
                expenses: backup.expenses,
                movements: backup.movements
            });
            if (!saved) {
                if (previousSettings === null) localStorage.removeItem(SETTINGS_STORAGE_KEY);
                else localStorage.setItem(SETTINGS_STORAGE_KEY, previousSettings);
                state.settings = readSettings();
                renderAllViews();
                return;
            }
            await restoreCancelledOrderStock(true);
            await Promise.all([
                syncInventoryItemsToServer(state.inventory, { silent: true }),
                syncMovementsToServer(state.movements, { silent: true }),
                syncExpensesBatchToServer(state.expenses, { silent: true })
            ]);
            message.textContent = "Respaldo restaurado correctamente.";
        } catch (error) {
            if (previousSettings === null) localStorage.removeItem(SETTINGS_STORAGE_KEY);
            else localStorage.setItem(SETTINGS_STORAGE_KEY, previousSettings);
            state.settings = readSettings();
            renderAllViews();
            throw error;
        }
    } catch (error) {
        console.error("No se pudo restaurar el respaldo local.", error);
        message.textContent = error.message || "No se pudo leer el archivo de respaldo.";
    } finally {
        event.target.value = "";
    }
}

async function clearTestData() {
    const testOrders = state.orders.filter(order => order.testData);
    const testDesigns = state.designs.filter(design => design.testData === true);
    const testExpenses = state.expenses.filter(expense => expense.testData === true);
    if (!testOrders.length && !testDesigns.length && !testExpenses.length) {
        alert("No hay pedidos, ventas o diseños marcados como datos de prueba.");
        return;
    }
    if (!window.confirm(`Se eliminarán ${testOrders.length} registros, ${testDesigns.length} diseños y ${testExpenses.length} gastos de prueba. ¿Continuar?`)) return;
    const prevInventory = state.inventory;
    const prevMovements = state.movements;
    let inventory = state.inventory;
    let movements = state.movements;
    testOrders.filter(order => order.stockDescontado && !order.stockRestituido).forEach(order => {
        const result = restoreOrderStock(order, inventory, movements);
        inventory = result.inventory;
        movements = result.movements;
    });
    persistERPData({
        orders: state.orders.filter(order => !order.testData),
        designs: state.designs.filter(design => design.testData !== true),
        expenses: state.expenses.filter(expense => expense.testData !== true),
        inventory,
        movements
    });
    await Promise.all([
        syncInventoryAndNewMovements(prevInventory, inventory, prevMovements, movements, { silent: true }),
        ...testExpenses.map(expense => deleteExpenseFromServer(expense.id, { silent: true }))
    ]);
}

function setSearch(value) {
    state.search = value.trim();
    renderActiveView();
}

function toggleMobileNavigation(open) {
    document.body.classList.toggle("sidebar-open", open);
    document.getElementById("mobile-menu-button").setAttribute("aria-expanded", String(open));
}

function closeMobileNavigation() {
    toggleMobileNavigation(false);
}

document.querySelectorAll("[data-view-target]").forEach(button => {
    button.addEventListener("click", () => setActiveView(button.dataset.viewTarget));
});

document.addEventListener("click", event => {
    const action = event.target.closest("[data-action]");
    if (action) {
        const { action: actionName, id } = action.dataset;
        if (actionName === "add-product") openProductForm();
        else if (actionName === "register-order") openManualOrderForm();
        else if (actionName === "register-sale") openManualOrderForm("sale");
        else if (actionName === "reload-products") loadProducts();
        else if (actionName === "add-inventory") openInventoryForm();
        else if (actionName === "edit-inventory") {
            const item = getInventoryItem(id);
            if (item) openInventoryForm(item);
        } else if (actionName === "add-design") openDesignForm();
        else if (actionName === "add-expense") openExpenseForm();
        else if (actionName === "delete-expense") {
            if (window.confirm("¿Eliminar este gasto?")) {
                persistERPData({ expenses: state.expenses.filter(item => item.id !== id) });
                deleteExpenseFromServer(id);
            }
        }
        else if (actionName === "add-payment") {
            const order = state.orders.find(item => item.id === id);
            if (order) openPaymentForm(order);
        } else if (actionName === "edit-order") {
            const order = state.orders.find(item => item.id === id);
            if (order) openManualOrderForm("order", null, order);
        } else if (actionName === "edit-cost") {
            const order = state.orders.find(item => item.id === id);
            if (order) openCostForm(order);
        } else if (actionName === "delete-design") {
            deleteDesign(id);
        } else if (actionName === "view-design") {
            openDesignPreview(state.designs.find(item => String(item.id) === String(id)));
        } else if (actionName === "use-design") {
            const design = state.designs.find(item => String(item.id) === String(id));
            if (design) {
                closeModal(designPreviewModal);
                openManualOrderForm("order", design);
            }
        } else if (actionName === "export-backup") exportBackup();
        else if (actionName === "export-report") exportReportCSV();
        else if (actionName === "export-clients") exportClientsCSV();
        else if (actionName === "new-order-client") {
            openManualOrderForm("order", null, null, {
                name: action.dataset.customer || "",
                phone: action.dataset.phone || ""
            });
        }
        else if (actionName === "import-backup") document.getElementById("backup-file").click();
        else if (actionName === "clear-test-data") clearTestData();
        else if (actionName === "edit-product") {
            const product = state.products.find(item => String(item.id) === id);
            if (product) openProductForm(product);
        } else if (actionName === "toggle-product") {
            const product = state.products.find(item => String(item.id) === id);
            if (product) changeProductStatus(product);
        } else if (actionName === "delete-product") {
            const product = state.products.find(item => String(item.id) === id);
            if (product) deleteProduct(product);
        }
    }

    const closeButton = event.target.closest("[data-close-modal]");
    if (closeButton) closeModal(closeButton.closest(".admin-modal"));
    if (event.target === productModal) closeModal(productModal);
    if (event.target === orderModal) closeModal(orderModal);
    if (event.target === inventoryModal) closeModal(inventoryModal);
    if (event.target === paymentModal) closeModal(paymentModal);
    if (event.target === designModal) closeModal(designModal);
    if (event.target === designPreviewModal) closeModal(designPreviewModal);
    if (event.target === referenceImageModal) closeModal(referenceImageModal);
    if (event.target === expenseModal) closeModal(expenseModal);
    if (event.target === costModal) closeModal(costModal);
});

document.getElementById("reference-modal-download")?.addEventListener("click", event => {
    const { refImg, filename } = event.currentTarget.dataset;
    if (refImg) downloadReferenceImage(refImg, filename || "diseno-referencia.png");
});

document.getElementById("notification-button").addEventListener("click", () => {
    setActiveView(getPendingOrders().length ? "orders" : "inventory");
});
document.getElementById("settings-logout").addEventListener("click", () => document.getElementById("btn-cerrar-sesion").click());
document.getElementById("mobile-menu-button").addEventListener("click", () => {
    toggleMobileNavigation(!document.body.classList.contains("sidebar-open"));
});
document.getElementById("sidebar-backdrop").addEventListener("click", closeMobileNavigation);
document.getElementById("dashboard-range").addEventListener("change", event => {
    state.range = Number(event.target.value);
    document.querySelectorAll("[data-sales-range]").forEach(button => {
        button.classList.toggle("is-active", Number(button.dataset.salesRange) === state.range);
    });
    renderDashboard();
});
document.querySelectorAll("[data-sales-range]").forEach(button => {
    button.addEventListener("click", () => {
        state.range = Number(button.dataset.salesRange);
        document.getElementById("dashboard-range").value = String(state.range);
        document.querySelectorAll("[data-sales-range]").forEach(item => {
            item.classList.toggle("is-active", item === button);
        });
        renderDashboard();
    });
});
globalSearch.addEventListener("input", event => setSearch(event.target.value));
document.getElementById("buscar-producto-admin").addEventListener("input", event => {
    state.productSearch = event.target.value.trim();
    renderProducts();
});
document.getElementById("filtro-categoria-admin").addEventListener("change", event => {
    state.productCategory = event.target.value;
    renderProducts();
});
document.getElementById("orders-status-filter").addEventListener("change", event => {
    state.orderStatus = event.target.value;
    renderOrders();
});
document.querySelectorAll("[data-client-filter]").forEach(button => {
    button.addEventListener("click", () => {
        state.clientFilter = button.dataset.clientFilter || "all";
        renderClients();
    });
});
document.getElementById("sales-search").addEventListener("input", renderSales);
document.getElementById("design-category-filter").addEventListener("change", renderDesigns);
document.getElementById("order-design").addEventListener("change", applySelectedDesignProduct);
document.getElementById("backup-file").addEventListener("change", restoreBackup);
document.getElementById("product-image").addEventListener("change", event => {
    handleImageInputPreview("product", event.target.files?.[0]);
});
document.getElementById("order-reference-image").addEventListener("change", event => {
    handleImageInputPreview("orderReference", event.target.files?.[0]);
});
document.getElementById("design-image").addEventListener("change", event => {
    handleImageInputPreview("design", event.target.files?.[0]);
});
productForm.addEventListener("submit", submitProduct);
manualOrderForm.addEventListener("submit", submitManualOrder);
inventoryForm.addEventListener("submit", submitInventory);
paymentForm.addEventListener("submit", submitPayment);
designForm.addEventListener("submit", submitDesign);
expenseForm.addEventListener("submit", submitExpense);
costForm.addEventListener("submit", submitCost);
document.getElementById("settings-form").addEventListener("submit", saveSettings);
document.getElementById("order-product").addEventListener("change", updateManualOrderAmount);
document.getElementById("order-quantity").addEventListener("input", updateManualOrderAmount);
document.getElementById("order-product-custom").addEventListener("input", updateManualOrderAmount);
document.getElementById("order-total").addEventListener("input", updateOrderFinancialPreview);
document.getElementById("order-production-cost").addEventListener("input", updateOrderFinancialPreview);
document.getElementById("product-category").addEventListener("change", () => {
    const recipe = getDefaultRecipe({
        nombre: document.getElementById("product-name").value,
        categoria: document.getElementById("product-category").value
    });
    document.getElementById("product-base-stock").value = recipe.baseId;
});
document.getElementById("product-name").addEventListener("input", () => {
    if (!document.getElementById("product-id").value) {
        const recipe = getDefaultRecipe({
            nombre: document.getElementById("product-name").value,
            categoria: document.getElementById("product-category").value
        });
        document.getElementById("product-base-stock").value = recipe.baseId;
    }
});
document.addEventListener("keydown", event => {
    const designCard = event.target.closest?.(".design-card");
    if (designCard && event.target === designCard && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        openDesignPreview(state.designs.find(item => String(item.id) === designCard.dataset.id));
    }
});
document.addEventListener("change", event => {
    const statusSelect = event.target.closest("[data-order-status]");
    if (statusSelect) updateOrderStatus(statusSelect.dataset.orderStatus, statusSelect.value);
});
document.addEventListener("keydown", event => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        globalSearch.focus();
    }
    if (event.key === "Escape") {
        if (referenceImageModal?.classList.contains("is-open")) closeModal(referenceImageModal);
        else if (productModal.classList.contains("is-open")) closeModal(productModal);
        else if (orderModal.classList.contains("is-open")) closeModal(orderModal);
        else if (inventoryModal.classList.contains("is-open")) closeModal(inventoryModal);
        else if (paymentModal.classList.contains("is-open")) closeModal(paymentModal);
        else if (designModal.classList.contains("is-open")) closeModal(designModal);
        else if (designPreviewModal.classList.contains("is-open")) closeModal(designPreviewModal);
        else if (expenseModal.classList.contains("is-open")) closeModal(expenseModal);
        else if (costModal.classList.contains("is-open")) closeModal(costModal);
        else closeMobileNavigation();
    }
});
window.addEventListener("storage", event => {
    if (event.key === SETTINGS_STORAGE_KEY) {
        state.settings = readSettings();
    } else if (event.key === ERP_STORAGE_KEY || event.key === null) {
        const data = readERPData();
        state.orders = data.orders;
        state.inventory = data.inventory;
        state.productRecipes = data.productRecipes;
        state.designs = data.designs;
        state.expenses = data.expenses;
        state.movements = data.movements;
    } else if (event.key === ORDER_STORAGE_KEY && !localStorage.getItem(ERP_STORAGE_KEY)) {
        state.orders = readLegacyOrders();
    } else {
        return;
    }
    restoreCancelledOrderStock();
    renderAllViews();
});

restoreCancelledOrderStock();
renderAllViews();
populateManualOrderProducts();
loadProducts();
loadActiveSession();
