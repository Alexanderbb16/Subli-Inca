// =====================================================
// SUBLI-INCA · PANEL DEL TALLER
// =====================================================

const ORDER_STORAGE_KEY = "subli_inca_orders";
const ERP_STORAGE_KEY = "subli_inca_erp";
const SALES_STORAGE_KEY = "subli_inca_sales";
const SETTINGS_STORAGE_KEY = "subli_inca_settings";
const PRODUCTS_CACHE_KEY = "subli_inca_admin_products_cache_v1";
const ORDER_STATUSES = ["Pendiente", "Diseño", "Producción", "Terminado", "Entregado", "Cancelado"];
const STOCK_DEDUCTING_STATUSES = ["Producción", "Terminado", "Entregado"];
const DESIGN_STATUSES = ["En revisión", "Aprobado", "Listo para taller"];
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
    ["llavero", "Llavero Sublimable"],
    ["pijama", "Pijama Sublimable"],
    ["base-personalizada", "Otro insumo base"]
].map(([id, name]) => ({ id, name, stock: 0, minimum: 5, isDefault: true }));
const DEFAULT_SETTINGS = {
    businessName: "SUBLI-INCA",
    legalId: "",
    businessAddress: "",
    deliveryEstimate: "",
    whatsapp: "51912689377",
    whatsappAdvisor1: "51912689377",
    whatsappAdvisor2: "51978323792",
    whatsappAdvisors: [
        { id: "advisor1", name: "Asesora 1", number: "51912689377", activo: true },
        { id: "advisor2", name: "Asesor 2", number: "51978323792", activo: true }
    ],
    receiptMessage: "Gracias por elegir SUBLI-INCA.",
    lowStockThreshold: 5
};
const CURRENCY_FORMATTER = new Intl.NumberFormat("es-PE", {
    style: "currency",
    currency: "PEN",
    minimumFractionDigits: 2
});
const PERU_TIMEZONE = "America/Lima";
const ISO_NAIVE_DATETIME_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/;
const DATE_FORMATTER = new Intl.DateTimeFormat("es-PE", {
    timeZone: PERU_TIMEZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true
});

function parseFechaPeru(fechaRaw) {
    if (fechaRaw instanceof Date) {
        return new Date(fechaRaw.getTime());
    }
    if (typeof fechaRaw === "number") {
        return new Date(fechaRaw);
    }
    if (typeof fechaRaw === "string") {
        const trimmed = fechaRaw.trim();
        if (!trimmed) return new Date(NaN);
        // El backend guarda LocalDateTime en America/Lima (UTC-5) sin sufijo; no añadir 'Z'
        const normalized = ISO_NAIVE_DATETIME_REGEX.test(trimmed) ? `${trimmed}-05:00` : trimmed;
        return new Date(normalized);
    }
    return new Date(NaN);
}

function formatFechaPeru(fechaRaw) {
    const date = parseFechaPeru(fechaRaw);
    return Number.isNaN(date.getTime()) ? "Fecha no disponible" : DATE_FORMATTER.format(date);
}

function getPeruDateKey(fechaRaw = new Date()) {
    const date = parseFechaPeru(fechaRaw);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleDateString("en-CA", { timeZone: PERU_TIMEZONE });
}
const ADMIN_API_BASE = window.SubliAuth.apiBase;
const initialERPData = readERPData();

const state = {
    view: "dashboard",
    products: [],
    orders: initialERPData.orders,
    inventory: initialERPData.inventory,
    productRecipes: initialERPData.productRecipes,
    designs: [],
    expenses: initialERPData.expenses,
    movements: initialERPData.movements,
    settings: readSettings(),
    range: 30,
    search: "",
    productSearch: "",
    productCategory: "",
    productSubcategory: "all",
    productStatus: "all",
    productSort: "recent",
    productPage: 1,
    orderStatus: "all",
    salesFilter: "all",
    clientFilter: "all",
    inventoryFilter: "all",
    inventorySearch: "",
    designStatusFilter: "all",
    reportRange: "all",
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
const clientEditModal = document.getElementById("client-edit-modal");
const subcategoriesModal = document.getElementById("subcategories-modal");
const productForm = document.getElementById("form-producto");
const manualOrderForm = document.getElementById("form-manual-order");
const inventoryForm = document.getElementById("inventory-form");
const paymentForm = document.getElementById("payment-form");
const designForm = document.getElementById("design-form");
const expenseForm = document.getElementById("expense-form");
const costForm = document.getElementById("cost-form");
const clientEditForm = document.getElementById("client-edit-form");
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
                designs: [],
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
    const createdAt = parseFechaPeru(raw.createdAt || raw.fecha || Date.now());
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

function normalizeWhatsAppAdvisorsSetting(saved) {
    const rawList = Array.isArray(saved?.whatsappAdvisors) ? saved.whatsappAdvisors : [];
    const fallback = String(saved?.whatsapp || "").replace(/\D/g, "");
    return DEFAULT_SETTINGS.whatsappAdvisors.map((base, index) => {
        const raw = rawList[index] && typeof rawList[index] === "object" ? rawList[index] : {};
        const legacyNumber = index === 0 ? saved?.whatsappAdvisor1 : saved?.whatsappAdvisor2;
        const number = String(raw.number || raw.telefono || legacyNumber || (index === 0 ? fallback : "") || base.number).replace(/\D/g, "") || base.number;
        const name = typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : base.name;
        const activo = typeof raw.activo === "boolean"
            ? raw.activo
            : (typeof raw.active === "boolean" ? raw.active : true);
        return { id: base.id, name, number, activo };
    });
}

function readSettings() {
    try {
        const saved = JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) || "{}");
        const safeSaved = saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
        const whatsappAdvisors = normalizeWhatsAppAdvisorsSetting(safeSaved);
        return {
            ...DEFAULT_SETTINGS,
            ...safeSaved,
            whatsappAdvisors,
            whatsappAdvisor1: whatsappAdvisors[0].number,
            whatsappAdvisor2: whatsappAdvisors[1].number,
            lowStockThreshold: Math.max(0, Number(safeSaved?.lowStockThreshold ?? DEFAULT_SETTINGS.lowStockThreshold) || 0)
        };
    } catch (error) {
        console.warn("No se pudo leer la configuración del taller.", error);
        return { ...DEFAULT_SETTINGS, whatsappAdvisors: DEFAULT_SETTINGS.whatsappAdvisors.map(item => ({ ...item })) };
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
    const createdAt = parseFechaPeru(raw.createdAt || raw.fecha || Date.now());
    const itemTotal = Number(normalizedItems.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0).toFixed(2));
    const total = Number(raw.total ?? raw.monto);
    const normalizedTotal = Number.isFinite(total) ? Math.max(0, Number(total.toFixed(2))) : itemTotal;
    const rawProductionCost = Math.max(0, Number((Number(raw.productionCost ?? raw.costoProduccion) || 0).toFixed(2)));
    const productionCost = raw.testData === true && rawProductionCost > normalizedTotal
        ? getEstimatedProductionCost(normalizedTotal)
        : rawProductionCost;
    let remainingPayable = normalizedTotal;
    const payments = [];
    if (Array.isArray(raw.payments)) {
        raw.payments.forEach(payment => {
            const rawAmount = Number(payment?.amount);
            if (!Number.isFinite(rawAmount) || rawAmount <= 0 || remainingPayable <= 0) return;
            const amount = Number(Math.min(Math.max(0, Number(rawAmount.toFixed(2))), remainingPayable).toFixed(2));
            if (amount <= 0) return;
            remainingPayable = Number(Math.max(0, remainingPayable - amount).toFixed(2));
            payments.push({
                amount,
                method: String(payment?.method || "No especificado"),
                createdAt: String(payment?.createdAt || raw.createdAt || new Date().toISOString())
            });
        });
    }
    const rawLegacyAdvance = Number(raw.montoPagado ?? raw.advancePaid ?? raw.adelanto ?? raw.advance);
    const legacyAdvance = Number.isFinite(rawLegacyAdvance)
        ? Number(Math.min(normalizedTotal, Math.max(0, Number(rawLegacyAdvance.toFixed(2)))).toFixed(2))
        : 0;
    if (!payments.length && legacyAdvance > 0) {
        payments.push({ amount: legacyAdvance, method: "No especificado", createdAt: raw.createdAt || new Date().toISOString() });
    }

    const inventoryDeducted = (raw.inventoryDeducted === true || raw.stockDescontado === true)
        && raw.stockRestituido !== true;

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
        inventoryDeducted,
        stockDescontado: inventoryDeducted,
        stockRestituido: raw.stockRestituido === true && !inventoryDeducted,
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
    const deducted = isOrderStockDeducted(order);
    return {
        ...(String(order.id).match(/^\d+$/) ? { id: Number(order.id) } : {}),
        codigo: order.code,
        clienteNombre: order.customer,
        clienteTelefono: order.phone,
        itemsJson: JSON.stringify({
            items: order.items,
            payments: order.payments,
            kind: order.kind,
            inventoryDeducted: deducted,
            stockRestituido: order.stockRestituido === true,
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
        stockDescontado: deducted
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
        const localOrders = state.orders.filter(order =>
            order
            && !serverCodes.has(order.code)
            && !/^\d+$/.test(String(order.id || ""))
        );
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

function syncOrderToServer(order, { silent = false } = {}) {
    if (!order || state.apiStatus === "offline") return Promise.resolve(null);
    return saveOrderToServer(order).catch(error => {
        console.error(`No se pudo sincronizar el pedido ${order.code} con MySQL.`, error);
        if (!silent) {
            alert(`No se pudo sincronizar el pedido #${order.code} con el servidor. El cambio quedó guardado en este navegador; verifica la conexión y vuelve a intentarlo.`);
        }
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
            alert("No se pudo sincronizar el inventario con el servidor. El cambio quedó guardado en este navegador; verifica la conexión.");
        }
        return null;
    }
}

async function saveInventoryItemToServer(item, { silent = false } = {}) {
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
        if (!silent) {
            alert(`No se pudo sincronizar el insumo "${item.name}" con el servidor. El cambio quedó guardado en este navegador.`);
        }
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
            alert("No se pudieron sincronizar los movimientos de inventario con el servidor.");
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
        alert("No se pudo sincronizar el gasto con el servidor. El cambio quedó guardado en este navegador.");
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
            alert("No se pudieron sincronizar los gastos con el servidor.");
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
            alert("No se pudo eliminar el gasto en el servidor. Verifica la conexión y vuelve a intentarlo.");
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

function convertGoogleDriveImageUrl(url) {
    const value = String(url || "").trim();
    const match = /^https?:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i.exec(value);
    if (match) return `https://drive.google.com/uc?export=view&id=${match[1]}`;
    return value;
}

function isDirectImageUrl(url) {
    const value = String(url || "").trim();
    if (!value) return false;
    if (/^data:image\//i.test(value)) return true;
    if (/^\/?(assets|uploads?)\//i.test(value)) return true;
    if (/^https?:\/\/drive\.google\.com\/(file\/d\/[a-zA-Z0-9_-]+|uc\?.*export=view)/i.test(value)) return true;
    if (/^https?:\/\//i.test(value)) {
        try {
            const parsed = new URL(value);
            return /\.(jpe?g|png|webp|gif|svg|avif)$/i.test(parsed.pathname);
        } catch {
            return false;
        }
    }
    return false;
}

function normalizeDesignCategory(raw) {
    const clean = String(raw || "").trim().replace(/\s+/g, " ");
    if (!clean) return "General";
    const key = normalizeText(clean);
    const canonicalMap = {
        taza: "Taza",
        tazas: "Taza",
        polo: "Polo",
        polos: "Polo",
        cojin: "Cojín",
        cojines: "Cojín",
        tomatodo: "Tomatodo",
        tomatodos: "Tomatodo",
        gorra: "Gorra",
        gorras: "Gorra",
        llavero: "Llavero",
        llaveros: "Llavero",
        polera: "Polera",
        poleras: "Polera",
        pijama: "Pijama",
        pijamas: "Pijama"
    };
    if (canonicalMap[key]) return canonicalMap[key];
    return clean.charAt(0).toLocaleUpperCase("es-PE") + clean.slice(1).toLocaleLowerCase("es-PE");
}

function getUniqueDesignCategories(designs = state.designs) {
    const byKey = new Map();
    (Array.isArray(designs) ? designs : []).forEach(design => {
        const normalized = normalizeDesignCategory(design?.category || design?.categoria);
        const key = normalizeText(normalized);
        if (key && !byKey.has(key)) byKey.set(key, normalized);
    });
    return [...byKey.values()].sort((a, b) => a.localeCompare(b, "es"));
}

function populateDesignCategoriesDatalist() {
    const datalist = document.getElementById("design-categories-list");
    if (!datalist) return;
    const baseCategories = ["Polo", "Taza", "Cojín", "Tomatodo", "Gorra", "Llavero"];
    const byKey = new Map();
    [...baseCategories, ...getUniqueDesignCategories(state.designs)].forEach(cat => {
        const normalized = normalizeDesignCategory(cat);
        const key = normalizeText(normalized);
        if (key && !byKey.has(key)) byKey.set(key, normalized);
    });
    datalist.replaceChildren(
        ...[...byKey.values()]
            .sort((a, b) => a.localeCompare(b, "es"))
            .map(cat => new Option(cat, cat))
    );
}

function isDesignImageAvailable(designOrUrl) {
    const url = typeof designOrUrl === "string"
        ? designOrUrl.trim()
        : String(designOrUrl?.image || designOrUrl?.imagenUrl || "").trim();
    if (!url) return false;
    if (url === "assets/studio/regalo.svg" || url === "/assets/studio/regalo.svg") return false;
    if (/^blob:/i.test(url)) return false;
    return /^(https?:\/\/|data:image\/(png|jpeg|jpg|webp|gif);base64,)/i.test(url);
}

function createDesignImageFallbackElement({ broken = false } = {}) {
    const fallback = document.createElement("div");
    fallback.className = "design-image-fallback";
    const icon = document.createElement("i");
    icon.className = "fa-regular fa-image";
    icon.setAttribute("aria-hidden", "true");
    const label = document.createElement("strong");
    label.textContent = broken ? "Imagen no disponible" : "Sin imagen cargada";
    const hint = document.createElement("small");
    hint.textContent = "Usa \"Editar\" para subir una nueva imagen";
    fallback.append(icon, label, hint);
    return fallback;
}

function normalizeDesign(raw) {
    if (!raw || typeof raw !== "object") return null;
    const name = String(raw.nombre || raw.name || raw.titulo || "").trim().replace(/\s+/g, " ");
    if (!name) return null;
    const category = normalizeDesignCategory(raw.categoria || raw.category);
    const rawStatus = String(raw.estado || raw.status || "").trim();
    const status = DESIGN_STATUSES.includes(rawStatus) ? rawStatus : "En revisión";
    const rawImage = String(raw.imagenUrl ?? raw.image ?? raw.imagen ?? "").trim();
    let externalUrl = String(raw.enlaceExterno ?? raw.externalUrl ?? "").trim();
    let image = "";

    if (rawImage && !/^blob:/i.test(rawImage) && rawImage !== "assets/studio/regalo.svg" && rawImage !== "/assets/studio/regalo.svg") {
        if (/^https?:\/\//i.test(rawImage)) {
            if (isDirectImageUrl(rawImage) || /res\.cloudinary\.com/i.test(rawImage)) {
                const converted = convertGoogleDriveImageUrl(rawImage);
                if (converted !== rawImage && !externalUrl) externalUrl = rawImage;
                image = converted;
            } else {
                if (!externalUrl) externalUrl = rawImage;
                image = "";
            }
        } else if (/^data:image\//i.test(rawImage)) {
            image = rawImage;
        }
    }
    return {
        id: String(raw.id || createOrderId()),
        name,
        category,
        status,
        productId: (raw.productoId ?? raw.productId) == null ? "" : String(raw.productoId ?? raw.productId),
        productName: String(raw.productoNombre ?? raw.productName ?? "").trim(),
        image,
        externalUrl,
        notes: String(raw.notas ?? raw.notes ?? "").trim(),
        createdAt: String(raw.fechaCreacion || raw.createdAt || new Date().toISOString())
    };
}

function toApiDesign(design) {
    const normalized = normalizeDesign(design);
    if (!normalized) return null;
    return {
        id: normalized.id,
        nombre: normalized.name,
        categoria: normalized.category,
        estado: normalized.status,
        productoId: normalized.productId || "",
        productoNombre: normalized.productName || "",
        imagenUrl: normalized.image || "",
        enlaceExterno: normalized.externalUrl || "",
        notas: normalized.notes || "",
        fechaCreacion: normalized.createdAt
    };
}

function readLegacyLocalDesigns() {
    try {
        const raw = localStorage.getItem(ERP_STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed?.designs) || !parsed.designs.length) return [];
        return parsed.designs.map(normalizeDesign).filter(Boolean);
    } catch {
        return [];
    }
}

function clearLegacyLocalDesigns() {
    try {
        const raw = localStorage.getItem(ERP_STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object" && "designs" in parsed) {
            delete parsed.designs;
            localStorage.setItem(ERP_STORAGE_KEY, JSON.stringify(parsed));
        }
    } catch (error) {
        console.warn("No se pudo limpiar la caché heredada de diseños.", error);
    }
}

async function uploadDesignImage(file, { alreadyOptimized = false } = {}) {
    const fileToUpload = alreadyOptimized ? file : await optimizarImagenAWebP(file, { maxWidth: 1200, quality: 0.9 });
    const formData = new FormData();
    formData.append("imagen", fileToUpload, fileToUpload.name || "diseno.jpg");
    const response = await fetchAdmin("/api/disenos/imagen", {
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
        throw new Error(serverMessage || `No se pudo subir la imagen del diseño (${response.status}).`);
    }
    const uploadedUrl = (await response.text()).trim();
    if (!/^https?:\/\//i.test(uploadedUrl)) {
        throw new Error("El servidor no devolvió una URL válida para la imagen.");
    }
    return uploadedUrl;
}

async function createDesignOnServer(design) {
    const payload = toApiDesign(design);
    const response = await fetchAdmin("/api/disenos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
    });
    if (!response.ok) {
        let serverMessage = "";
        try {
            const err = await response.json();
            serverMessage = err?.message || "";
        } catch {
            // Ignora cuerpos de error sin JSON
        }
        throw new Error(serverMessage || `No se pudo guardar el diseño en el servidor (${response.status}).`);
    }
    return normalizeDesign(await response.json());
}

async function updateDesignOnServer(id, design) {
    const payload = toApiDesign(design);
    const response = await fetchAdmin(`/api/disenos/${encodeURIComponent(id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
    });
    if (!response.ok) {
        let serverMessage = "";
        try {
            const err = await response.json();
            serverMessage = err?.message || "";
        } catch {
            // Ignora cuerpos de error sin JSON
        }
        throw new Error(serverMessage || `No se pudo actualizar el diseño en el servidor (${response.status}).`);
    }
    return normalizeDesign(await response.json());
}

async function deleteDesignFromServer(id) {
    const response = await fetchAdmin(`/api/disenos/${encodeURIComponent(id)}`, {
        method: "DELETE"
    });
    if (response.status === 404) return true;
    if (!response.ok) {
        throw new Error(`No se pudo eliminar el diseño en el servidor (${response.status}).`);
    }
    return true;
}

async function loadDesigns() {
    try {
        const response = await fetchAdmin("/api/disenos", { cache: "no-store" });
        if (!response.ok) throw new Error(`El backend respondió (${response.status}) al consultar diseños.`);
        const records = await response.json();
        if (!Array.isArray(records)) throw new TypeError("La API de diseños devolvió un formato inesperado.");

        if (!records.length) {
            const legacyDesigns = readLegacyLocalDesigns();
            if (legacyDesigns.length) {
                const migrated = [];
                for (const legacy of legacyDesigns) {
                    try {
                        const saved = await createDesignOnServer(legacy);
                        if (saved) migrated.push(saved);
                    } catch (migrationError) {
                        console.warn("No se pudo migrar un diseño heredado al servidor.", legacy?.name, migrationError);
                    }
                }
                clearLegacyLocalDesigns();
                state.designs = migrated;
                renderDesigns();
                return;
            }
        }

        clearLegacyLocalDesigns();
        state.designs = records.map(normalizeDesign).filter(Boolean);
        renderDesigns();
    } catch (error) {
        console.error("No se pudieron cargar los diseños desde el backend.", error);
    }
}

function persistERPData(nextData) {
    const snapshot = {
        orders: nextData.orders || state.orders,
        inventory: nextData.inventory || state.inventory,
        productRecipes: nextData.productRecipes || state.productRecipes,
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
    if (Array.isArray(nextData.designs)) {
        state.designs = nextData.designs.map(normalizeDesign).filter(Boolean);
    }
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
    if (!order) return 0;
    const payments = Array.isArray(order.payments) ? order.payments : [];
    const paidFromPayments = payments.reduce((sum, payment) => sum + Math.max(0, Number(payment?.amount) || 0), 0);
    const fallbackPaid = Math.max(0, Number(order.montoPagado ?? order.advancePaid ?? order.adelanto ?? order.advance) || 0);
    const rawPaid = paidFromPayments > 0 ? paidFromPayments : fallbackPaid;
    return Number(rawPaid.toFixed(2));
}

function getReceivable(order) {
    if (!order || isCancelled(order)) return 0;
    const total = Math.max(0, Number(order.total) || 0);
    const balance = Number(Math.max(0, total - getPaidAmount(order)).toFixed(2));
    return balance > 0.009 ? balance : 0;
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
    if (!order || isCancelled(order)) return 0;
    const total = Math.max(0, Number(order.total) || 0);
    const paid = getPaidAmount(order);
    return Number(Math.min(paid, total).toFixed(2));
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
    const revenue = Number(
        financialOrders.reduce((sum, order) => sum + getRecognizedRevenue(order), 0).toFixed(2)
    );
    const costedOrders = financialOrders.filter(order => order.costRecorded);
    const costs = Number(
        costedOrders.reduce((sum, order) => sum + Math.max(0, Number(order.productionCost) || 0), 0).toFixed(2)
    );
    const expenseTotal = Number(
        expenses.reduce((sum, expense) => sum + Math.max(0, Number(expense.amount) || 0), 0).toFixed(2)
    );
    const paid = revenue;
    const receivableOrders = [...new Map([...activeOrders, ...financialOrders].map(order => [order.id, order])).values()];
    const receivable = Number(
        receivableOrders.reduce((sum, order) => sum + getReceivable(order), 0).toFixed(2)
    );
    const profit = costedOrders.length === financialOrders.length
        ? Number((revenue - costs - expenseTotal).toFixed(2))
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
    const value = typeof window.sanitizeUrl === "function"
        ? window.sanitizeUrl(image, { allowDataImage: true, allowRelative: true, fallback: "" })
        : String(image || "").trim();
    if (!value) return "assets/studio/regalo.svg";
    if (/^(https?:\/\/|data:image\/(png|jpeg|jpg|webp|gif);base64,)/i.test(value)) return value;
    const path = value.replace(/\\/g, "/").replace(/^\/+/, "");
    if (/^uploads?\//i.test(path)) {
        const parsed = new URL(path, `${ADMIN_API_BASE}/`);
        return (parsed.protocol === "http:" || parsed.protocol === "https:") ? parsed.href : "assets/studio/regalo.svg";
    }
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
    return formatFechaPeru(value);
}

function getOrderDateKey(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function isCustomizedOrder(order) {
    return order.items.some(item => item.note.trim() || item.designName.trim());
}

function getPendingOrders(orders = state.orders) {
    return (Array.isArray(orders) ? orders : []).filter(order => Boolean(order) && !["Entregado", "Cancelado"].includes(order.status));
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
    if (sidebarLabel) {
        sidebarLabel.textContent = status === "online"
            ? "Sistema en línea"
            : status === "offline"
                ? "Modo local activo"
                : "Conectando con el sistema...";
    }
    const settingsServerStatus = document.getElementById("settings-server-status");
    if (settingsServerStatus) {
        settingsServerStatus.className = `settings-server-pill is-${status}`;
        settingsServerStatus.replaceChildren();
        const sDot = document.createElement("span");
        sDot.className = "connection-dot";
        const sLabel = document.createElement("span");
        sLabel.textContent = status === "online"
            ? "Sistema conectado y sincronizado"
            : status === "offline"
                ? "Trabajando en modo local (sin conexión al servidor)"
                : "Verificando conexión...";
        settingsServerStatus.append(sDot, sLabel);
    }
}

const FEATURED_PRODUCTS_STORAGE_KEY = "subli_inca_featured_products";
const FALLBACK_CATALOG_TAXONOMY = [
    { name: "Especial Navidad", subcategories: ["Gorros navideños", "Polos navideños", "Tazas navideñas", "Esferas navideñas", "Pijamas"], festive: true },
    { name: "Polos", subcategories: ["Clásico", "Princesa", "Oversize", "Boxy Fit"] },
    { name: "Poleras", subcategories: ["Con capucha", "Sin capucha", "Casaca con capucha"] },
    { name: "Bodies", subcategories: ["Manga larga", "Manga corta"] },
    { name: "Gorros", subcategories: ["Niños", "Adultos"] },
    { name: "Tomatodos", subcategories: ["500 ml", "600 ml", "Aluminio"] },
    { name: "Tazas", subcategories: [] },
    { name: "Cojines", subcategories: [] }
];
const deleteProductConfirmTimers = new WeakMap();

function getCatalogTaxonomy() {
    if (typeof window.getSubliCatalogTaxonomy === "function") {
        return window.getSubliCatalogTaxonomy();
    }
    return Array.isArray(window.SUBLI_CATALOG_TAXONOMY) && window.SUBLI_CATALOG_TAXONOMY.length
        ? window.SUBLI_CATALOG_TAXONOMY
        : FALLBACK_CATALOG_TAXONOMY;
}

function readFeaturedProductsMap() {
    try {
        const parsed = JSON.parse(localStorage.getItem(FEATURED_PRODUCTS_STORAGE_KEY) || "{}");
        return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch {
        return {};
    }
}

function writeFeaturedProductsMap(map) {
    try {
        localStorage.setItem(FEATURED_PRODUCTS_STORAGE_KEY, JSON.stringify(map));
    } catch (error) {
        console.warn("No se pudo guardar el estado de destacados en localStorage.", error);
    }
}

function isProductFeatured(product) {
    if (!product) return false;
    if (product.destacado === true || product.destacado === 1 || product.destacado === "true") return true;
    if (product.destacado === false || product.destacado === 0 || product.destacado === "false") return false;
    const map = readFeaturedProductsMap();
    return Boolean(map[String(product.id)]);
}

function readProductsCache() {
    try {
        const parsed = JSON.parse(localStorage.getItem(PRODUCTS_CACHE_KEY) || "[]");
        return Array.isArray(parsed) ? parsed.filter(item => item && typeof item === "object") : [];
    } catch {
        return [];
    }
}

function persistProductsCache(products) {
    if (!Array.isArray(products)) return false;
    try {
        localStorage.setItem(PRODUCTS_CACHE_KEY, JSON.stringify(products));
        return true;
    } catch (error) {
        try {
            const compact = products.map(product => ({
                ...product,
                imagen: typeof product?.imagen === "string" && product.imagen.startsWith("data:") && product.imagen.length > 40000
                    ? ""
                    : (product?.imagen || ""),
                galeriaJson: "[]",
                imagenesAdicionales: "[]"
            }));
            localStorage.setItem(PRODUCTS_CACHE_KEY, JSON.stringify(compact));
            return true;
        } catch (fallbackError) {
            console.warn("No se pudo guardar el caché local de productos (cuota excedida).", fallbackError || error);
            return false;
        }
    }
}

async function loadProducts() {
    updateConnectionStatus("loading", "Conectando con el backend...");
    try {
        const response = await fetchAdmin("/api/productos/admin");
        if (!response.ok) throw new Error(`El backend respondió (${response.status}) al consultar productos.`);
        const products = await response.json();
        if (!Array.isArray(products)) throw new TypeError("La API de productos devolvió un formato inesperado.");
        const featuredMap = readFeaturedProductsMap();
        state.products = products.map(product => ({
            ...product,
            destacado: typeof product.destacado === "boolean"
                ? product.destacado
                : (product.destacado === 1 || product.destacado === "true" || Boolean(featuredMap[String(product.id)]))
        }));
        persistProductsCache(state.products);
        updateConnectionStatus("online", "Sistema en línea · Datos sincronizados");
    } catch (error) {
        updateConnectionStatus("offline", "Modo local · sin conexión al servidor");
        console.error("No se pudo cargar el catálogo administrativo.", error);
        if (!state.products.length) {
            const cached = readProductsCache();
            if (cached.length) state.products = cached;
        }
    }
    await loadOrders();
    await Promise.all([loadInventory(), loadMovements(), loadExpenses(), loadDesigns()]);
    await restoreCancelledOrderStock(true);
    renderAllViews();
    populateManualOrderProducts();
    populateInventorySelectors();
    populateProductCategoryFilter();
}

function setActiveView(viewName) {
    const allowedViews = new Set(["dashboard", "sales", "orders", "products", "designs", "clients", "inventory", "reports", "reclamaciones", "settings"]);
    state.view = allowedViews.has(viewName) ? viewName : "dashboard";
    hideAdminToast();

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
    if (state.view === "designs" && state.apiStatus !== "offline") {
        loadDesigns();
    }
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
    else if (state.view === "reclamaciones") renderReclamaciones();
    else if (state.view === "settings") renderSettings();
}

function getCriticalStockItems(inventory = state.inventory) {
    return (Array.isArray(inventory) ? inventory : []).filter(isLowStock);
}

function updatePendingIndicators() {
    const count = getPendingOrders().length;
    const pendingBadge = document.getElementById("pending-orders-badge");
    if (pendingBadge) {
        pendingBadge.textContent = String(count);
        pendingBadge.hidden = count <= 0;
    }
    const lowStock = getCriticalStockItems().length;
    const lowBadge = document.getElementById("low-stock-badge");
    if (lowBadge) {
        lowBadge.textContent = String(lowStock);
        lowBadge.hidden = lowStock <= 0;
    }
    const totalNotifications = count + lowStock;
    const notifBadge = document.getElementById("notification-count");
    if (notifBadge) {
        notifBadge.textContent = String(totalNotifications);
        notifBadge.hidden = totalNotifications <= 0;
    }
    const ordersCount = document.getElementById("orders-result-count");
    if (ordersCount) ordersCount.textContent = `${state.orders.length} ${state.orders.length === 1 ? "pedido" : "pedidos"}`;
    if (typeof renderNotificationPopover === "function") renderNotificationPopover();
}

function renderDashboard() {
    const rangeOrders = getOrdersInRange();
    const financialOrders = getFinancialOrdersInRange();
    const totals = getFinancialTotals(rangeOrders, getExpensesInRange(), financialOrders);
    const rangedFinancialOrders = totals.financialOrders;
    const activeClients = new Set(
        rangedFinancialOrders
            .map(order => normalizeClientPhoneKey(order.phone) || normalizeClientNameKey(order.customer))
            .filter(Boolean)
    );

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
        .filter(order => !isCancelled(order) && matchesSearch(orderSearchValues(order)))
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 3);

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
    const totalOperations = counts.reduce((sum, count) => sum + count, 0);
    const opsCountEl = document.getElementById("sales-operations-count");
    if (opsCountEl) {
        opsCountEl.textContent = `${totalOperations} ${totalOperations === 1 ? "operación registrada" : "operaciones registradas"}`;
    }
    const maxValue = Math.max(0, ...values);
    const plotMaxValue = maxValue || 1;
    const left = 44;
    const right = 706;
    const top = 14;
    const bottom = 194;
    const points = values.map((value, index) => {
        const x = left + (values.length < 2 ? 0 : (index / (values.length - 1)) * (right - left));
        const y = bottom - (value / plotMaxValue) * (bottom - top);
        return [x, y];
    });
    const linePath = points.map(([x, y], index) => `${index ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
    const areaPath = `${linePath} L${right},${bottom} L${left},${bottom} Z`;
    const namespace = "http://www.w3.org/2000/svg";
    chart.replaceChildren();
    const tooltip = document.getElementById("sales-chart-tooltip");
    if (tooltip) tooltip.hidden = true;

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
        ["0%", "#7c3aed", "0.34"],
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

    const hoverGuide = document.createElementNS(namespace, "line");
    hoverGuide.setAttribute("y1", String(top));
    hoverGuide.setAttribute("y2", String(bottom));
    hoverGuide.setAttribute("stroke", "rgba(168, 85, 247, 0.45)");
    hoverGuide.setAttribute("stroke-width", "1.2");
    hoverGuide.setAttribute("stroke-dasharray", "3 3");
    hoverGuide.style.display = "none";
    chart.appendChild(hoverGuide);

    const activeDot = document.createElementNS(namespace, "circle");
    activeDot.setAttribute("r", "5.5");
    activeDot.setAttribute("fill", "#c084fc");
    activeDot.setAttribute("stroke", "#ffffff");
    activeDot.setAttribute("stroke-width", "2");
    activeDot.style.display = "none";
    chart.appendChild(activeDot);

    const showDayTooltip = (x, y, index) => {
        if (!tooltip) return;
        const date = new Date(`${dateKeys[index]}T12:00:00`);
        const formattedDate = date.toLocaleDateString("es-PE", { timeZone: PERU_TIMEZONE, day: "numeric", month: "short", year: "numeric" });
        const dayAmount = values[index] || 0;
        const dayCount = counts[index] || 0;
        tooltip.replaceChildren();
        const dateEl = document.createElement("span");
        dateEl.className = "sales-tooltip-date";
        dateEl.textContent = formattedDate;
        const amountEl = document.createElement("strong");
        amountEl.className = "sales-tooltip-amount";
        amountEl.textContent = formatCurrency(dayAmount);
        const countEl = document.createElement("small");
        countEl.className = "sales-tooltip-count";
        countEl.textContent = `${dayCount} ${dayCount === 1 ? "pedido" : "pedidos"}`;
        tooltip.append(dateEl, amountEl, countEl);
        tooltip.hidden = false;

        const leftPct = Math.min(86, Math.max(14, (x / 720) * 100));
        const topPct = Math.max(8, ((y - 16) / 240) * 100);
        tooltip.style.left = `${leftPct.toFixed(2)}%`;
        tooltip.style.top = `${topPct.toFixed(2)}%`;

        hoverGuide.setAttribute("x1", String(x));
        hoverGuide.setAttribute("x2", String(x));
        hoverGuide.style.display = "";
        activeDot.setAttribute("cx", String(x));
        activeDot.setAttribute("cy", String(y));
        activeDot.style.display = "";
    };

    const hideDayTooltip = () => {
        if (tooltip) tooltip.hidden = true;
        hoverGuide.style.display = "none";
        activeDot.style.display = "none";
    };

    chart.onmouseleave = hideDayTooltip;

    points.forEach(([x, y], index) => {
        const hasActivity = values[index] > 0 || counts[index] > 0;
        const showStaticDot = hasActivity || days <= 14 || index % Math.ceil(days / 7) === 0 || index === points.length - 1;
        if (showStaticDot) {
            if (hasActivity) {
                const halo = document.createElementNS(namespace, "circle");
                halo.setAttribute("cx", String(x));
                halo.setAttribute("cy", String(y));
                halo.setAttribute("r", "8");
                halo.setAttribute("fill", "#a855f7");
                halo.setAttribute("opacity", "0.2");
                chart.appendChild(halo);
            }
            const point = document.createElementNS(namespace, "circle");
            point.setAttribute("cx", String(x));
            point.setAttribute("cy", String(y));
            point.setAttribute("r", hasActivity ? "3.8" : "2.6");
            point.setAttribute("fill", hasActivity ? "#e9d5ff" : "#a855f7");
            point.setAttribute("stroke", "#0b0b12");
            point.setAttribute("stroke-width", "1.8");
            chart.appendChild(point);
        }

        const hit = document.createElementNS(namespace, "circle");
        hit.setAttribute("cx", String(x));
        hit.setAttribute("cy", String(y));
        hit.setAttribute("r", "11");
        hit.setAttribute("fill", "transparent");
        hit.setAttribute("class", "sales-chart-hit");
        hit.addEventListener("mouseenter", () => showDayTooltip(x, y, index));
        hit.addEventListener("touchstart", event => {
            event.preventDefault();
            showDayTooltip(x, y, index);
        }, { passive: false });
        chart.appendChild(hit);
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
        label.textContent = date.toLocaleDateString("es-PE", { timeZone: PERU_TIMEZONE, day: "numeric", month: "short" });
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

function getTopSellingProducts(orders = state.orders, products = state.products, { query = "", limit = 4 } = {}) {
    const counts = new Map();
    const catalog = Array.isArray(products) ? products : [];
    const validOrders = getFinancialOrders(Array.isArray(orders) ? orders : []);
    validOrders.forEach(order => {
        if (isCancelled(order)) return;
        (Array.isArray(order.items) ? order.items : []).forEach(item => {
            const name = String(item?.productName || "Producto personalizado").trim();
            const key = String(item?.productId || "") || normalizeText(name) || "producto";
            const qty = Math.max(1, Number(item?.quantity) || 1);
            const rev = Number(((Number(item?.unitPrice) || 0) * qty).toFixed(2));
            const catalogMatch = catalog.find(p =>
                (item?.productId && String(p?.id) === String(item.productId))
                || normalizeText(p?.nombre) === normalizeText(name)
            );
            const resolvedImage = String(item?.image || catalogMatch?.imagen || "").trim() || "assets/studio/regalo.svg";
            const current = counts.get(key) || { name, count: 0, revenue: 0, image: resolvedImage };
            current.count += qty;
            current.revenue = Number((current.revenue + rev).toFixed(2));
            if ((!current.image || current.image === "assets/studio/regalo.svg") && resolvedImage) {
                current.image = resolvedImage;
            }
            counts.set(key, current);
        });
    });

    const allEntries = [...counts.values()];
    const totalUnits = allEntries.reduce((sum, item) => sum + item.count, 0);
    const normalizedQuery = normalizeText(query);
    const ordered = allEntries
        .filter(item => !normalizedQuery || normalizeText(item.name).includes(normalizedQuery))
        .sort((a, b) => (b.count !== a.count ? b.count - a.count : b.revenue - a.revenue))
        .slice(0, limit);
    const maxCount = ordered[0]?.count || 0;
    return {
        totalUnits,
        items: ordered.map(item => ({
            ...item,
            barPct: maxCount > 0 ? Math.max(8, Math.round((item.count / maxCount) * 100)) : 0
        }))
    };
}

function renderTopProducts(containerId = "top-products") {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.replaceChildren();
    const { totalUnits, items: ordered } = getTopSellingProducts(state.orders, state.products, {
        query: state.search,
        limit: 4
    });
    if (containerId === "top-products") {
        const countEl = document.getElementById("catalog-product-count");
        if (countEl) countEl.textContent = `${totalUnits} ${totalUnits === 1 ? "unidad" : "unidades"}`;
    }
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
        label.title = item.name;
        const track = document.createElement("span");
        track.className = "top-product-track";
        track.setAttribute("role", "img");
        track.setAttribute(
            "aria-label",
            `${item.count} ${item.count === 1 ? "unidad vendida" : "unidades vendidas"}`
        );
        const bar = document.createElement("span");
        bar.style.width = `${item.barPct}%`;
        track.appendChild(bar);
        details.append(label, track);
        const countLabel = document.createElement("small");
        countLabel.className = "top-product-count";
        countLabel.textContent = `${item.count} ${item.count === 1 ? "unidad" : "unidades"}`;
        row.append(rank, image, details, countLabel);
        container.appendChild(row);
    });
}

function matchesOrderStatusFilter(order, filterValue) {
    if (!filterValue || filterValue === "all") return true;
    return order.status === filterValue;
}

function getOrderStatusToneClass(status) {
    switch (status) {
        case "Pendiente":
            return "status-tone-pending";
        case "Diseño":
            return "status-tone-design";
        case "Producción":
            return "status-tone-production";
        case "Terminado":
            return "status-tone-finished";
        case "Entregado":
            return "status-tone-delivered";
        case "Cancelado":
            return "status-tone-cancelled";
        default:
            return "status-tone-pending";
    }
}

function renderOrders() {
    if (!orderList) return;
    const searchedOrders = [...state.orders]
        .filter(order => matchesSearch(orderSearchValues(order)));

    const pillCounts = { all: searchedOrders.length };
    ORDER_STATUSES.forEach(status => {
        pillCounts[status] = searchedOrders.filter(order => order.status === status).length;
    });
    const pillsWrap = document.getElementById("orders-status-pills");
    if (pillsWrap) {
        pillsWrap.querySelectorAll(".orders-status-pill[data-order-filter]").forEach(pill => {
            const key = pill.dataset.orderFilter || "all";
            const active = state.orderStatus === key;
            pill.classList.toggle("is-active", active);
            pill.setAttribute("aria-pressed", String(active));
            const countEl = pill.querySelector("[data-order-filter-count]");
            if (countEl && Object.prototype.hasOwnProperty.call(pillCounts, key)) {
                countEl.textContent = String(pillCounts[key]);
            }
        });
    }

    const orders = searchedOrders
        .filter(order => matchesOrderStatusFilter(order, state.orderStatus))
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

function createSalesBadge(text, variant) {
    const badge = document.createElement("span");
    badge.className = `sales-pill-badge sales-badge-${variant}`;
    badge.textContent = text;
    return badge;
}

function getOrderPaymentMethodLabel(order) {
    const payments = Array.isArray(order?.payments) ? order.payments : [];
    const methods = [...new Set(
        payments
            .map(payment => String(payment?.method || "").trim())
            .filter(Boolean)
    )];
    return methods.join(" · ");
}

function isIncludedInSalesView(order) {
    return isCancelled(order)
        || isFinanciallyRecognized(order)
        || getReceivable(order) > 0;
}

function matchesSalesFilter(order, filterValue) {
    if (!filterValue || filterValue === "all") return true;
    const cancelled = isCancelled(order);
    if (filterValue === "cancelled") return cancelled;
    if (filterValue === "pending") return !cancelled && getReceivable(order) > 0;
    if (filterValue === "paid") return !cancelled && getReceivable(order) <= 0;
    return true;
}

function renderSales() {
    const body = document.getElementById("sales-list");
    if (!body) return;
    const totals = getFinancialTotals();
    document.getElementById("sales-lifetime-total").textContent = formatCurrency(totals.revenue);
    document.getElementById("sales-paid-total").textContent = formatCurrency(totals.paid);
    document.getElementById("sales-receivable-total").textContent = formatCurrency(totals.receivable);
    document.getElementById("sales-profit-total").textContent = totals.profit === null ? "Pendiente" : formatCurrency(totals.profit);
    const searchInput = document.getElementById("sales-search");
    const query = normalizeText(`${state.search} ${searchInput ? searchInput.value : ""}`);
    const searchedSales = [...state.orders]
        .filter(isIncludedInSalesView)
        .filter(order => {
            if (!query) return true;
            const productsText = (Array.isArray(order.items) ? order.items : []).map(item => item?.productName || "").join(" ");
            const paymentMethod = getOrderPaymentMethodLabel(order);
            return normalizeText(`${order.code} ${order.customer} ${order.phone} ${paymentMethod} ${productsText}`).includes(query);
        });

    const salesCounts = {
        all: searchedSales.length,
        paid: searchedSales.filter(order => matchesSalesFilter(order, "paid")).length,
        pending: searchedSales.filter(order => matchesSalesFilter(order, "pending")).length,
        cancelled: searchedSales.filter(order => matchesSalesFilter(order, "cancelled")).length
    };
    const salesPillsWrap = document.getElementById("sales-status-pills");
    if (salesPillsWrap) {
        salesPillsWrap.querySelectorAll(".orders-status-pill[data-sales-filter]").forEach(pill => {
            const key = pill.dataset.salesFilter || "all";
            const active = state.salesFilter === key;
            pill.classList.toggle("is-active", active);
            pill.setAttribute("aria-pressed", String(active));
            const countEl = pill.querySelector("[data-sales-filter-count]");
            if (countEl && Object.prototype.hasOwnProperty.call(salesCounts, key)) {
                countEl.textContent = String(salesCounts[key]);
            }
        });
    }

    const orders = searchedSales
        .filter(order => matchesSalesFilter(order, state.salesFilter))
        .sort((a, b) => getFinancialDate(b) - getFinancialDate(a));
    document.getElementById("sales-result-count").textContent = `${orders.length} ${orders.length === 1 ? "registro" : "registros"}`;
    body.replaceChildren();
    if (!orders.length) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.className = "sales-empty-cell";
        cell.colSpan = 6;
        cell.textContent = state.orders.length ? "No hay ventas con estos filtros." : "Aún no hay ventas ni pedidos registrados.";
        row.appendChild(cell);
        body.appendChild(row);
        return;
    }
    const fragment = document.createDocumentFragment();
    orders.forEach(order => {
        const cancelled = isCancelled(order);
        const recognized = isFinanciallyRecognized(order);
        const receivable = getReceivable(order);
        const paidAmount = getPaidAmount(order);
        const paymentMethod = getOrderPaymentMethodLabel(order);
        const row = document.createElement("tr");
        if (cancelled) row.className = "is-cancelled-row";

        const code = document.createElement("td");
        code.className = "sales-code-cell";
        const codeStrong = document.createElement("strong");
        codeStrong.textContent = `${order.kind === "sale" ? "Venta" : "Pedido"} #${order.code}`;
        codeStrong.title = codeStrong.textContent;
        const date = document.createElement("small");
        date.textContent = `${formatDate(order.createdAt)} · ${order.status}`;
        code.append(codeStrong, date);

        const customer = document.createElement("td");
        customer.className = "sales-customer-cell";
        const customerName = document.createElement("span");
        customerName.className = "sales-customer-name";
        customerName.textContent = order.customer;
        customerName.title = order.customer;
        customer.appendChild(customerName);

        const totalPaid = document.createElement("td");
        totalPaid.className = "num-col sales-total-paid-cell";
        if (cancelled) {
            totalPaid.appendChild(createSalesBadge("Excluido", "excluded"));
            if (paidAmount > 0) {
                const cancelledSub = document.createElement("small");
                cancelledSub.className = "sales-paid-sub is-cancelled-advance";
                cancelledSub.textContent = `Adelanto: ${formatCurrency(paidAmount)}`;
                cancelledSub.title = "Adelanto de pedido cancelado";
                totalPaid.appendChild(cancelledSub);
            }
        } else {
            const totalStrong = document.createElement("strong");
            totalStrong.className = "sales-total-main";
            totalStrong.textContent = formatCurrency(order.total);
            totalPaid.appendChild(totalStrong);

            const paidSub = document.createElement("small");
            paidSub.className = paidAmount > 0 ? "sales-paid-sub" : "sales-paid-sub is-unpaid";
            paidSub.textContent = paidAmount > 0
                ? `Pagado: ${formatCurrency(paidAmount)}`
                : "Sin abonos";
            if (paidAmount > 0 && paymentMethod) {
                paidSub.title = `Método: ${paymentMethod}`;
            }
            totalPaid.appendChild(paidSub);
        }

        const due = document.createElement("td");
        due.className = "num-col";
        if (cancelled) {
            due.textContent = "—";
            due.classList.add("sales-amount-muted");
        } else {
            due.textContent = formatCurrency(receivable);
            if (receivable > 0) due.classList.add("sales-amount-due");
            else due.classList.add("sales-amount-muted");
        }

        const profit = document.createElement("td");
        profit.className = "num-col";
        if (cancelled) {
            profit.appendChild(createSalesBadge("Excluido", "excluded"));
        } else if (recognized && order.costRecorded) {
            const netProfit = Number((getRecognizedRevenue(order) - order.productionCost).toFixed(2));
            profit.textContent = formatCurrency(netProfit);
            profit.classList.add(netProfit >= 0 ? "sales-amount-profit" : "sales-amount-loss");
        } else {
            profit.appendChild(createSalesBadge("Pendiente", "pending"));
        }

        const action = document.createElement("td");
        action.className = "action-col";
        const actionWrap = document.createElement("div");
        actionWrap.className = "sales-action-cell";

        if (cancelled) {
            actionWrap.appendChild(createSalesBadge("Cancelado", "cancelled"));
        } else {
            const costButton = document.createElement("button");
            costButton.type = "button";
            costButton.className = "sales-cost-btn";
            costButton.dataset.action = "edit-cost";
            costButton.dataset.id = order.id;
            costButton.title = order.costRecorded ? "Editar costo de producción" : "Registrar costo de producción";
            costButton.setAttribute("aria-label", costButton.title);
            costButton.innerHTML = '<i class="fa-regular fa-pen-to-square" aria-hidden="true"></i><span>Costo</span>';
            actionWrap.appendChild(costButton);

            if (receivable > 0) {
                const payButton = document.createElement("button");
                payButton.type = "button";
                payButton.className = "order-action-btn order-action-pay sales-pay-btn";
                payButton.dataset.action = "add-payment";
                payButton.dataset.id = order.id;
                payButton.innerHTML = '<i class="fa-solid fa-coins" aria-hidden="true"></i><span>Abonar</span>';
                actionWrap.appendChild(payButton);
            } else {
                actionWrap.appendChild(createSalesBadge("✓ Pagado", "paid"));
            }

            const cancelButton = document.createElement("button");
            cancelButton.type = "button";
            cancelButton.className = "sales-cancel-btn";
            cancelButton.dataset.action = "cancel-sale";
            cancelButton.dataset.id = order.id;
            cancelButton.setAttribute("aria-label", `Anular ${order.kind === "sale" ? "venta" : "pedido"} #${order.code}`);
            cancelButton.innerHTML = '<i class="fa-solid fa-ban" aria-hidden="true"></i><span>Anular</span>';
            actionWrap.appendChild(cancelButton);
        }

        action.appendChild(actionWrap);
        row.append(code, customer, totalPaid, due, profit, action);
        fragment.appendChild(row);
    });
    body.appendChild(fragment);
}

function getDesignStatusCounts(designs = state.designs) {
    const list = (Array.isArray(designs) ? designs : []).map(normalizeDesign).filter(Boolean);
    const counts = { all: list.length };
    DESIGN_STATUSES.forEach(status => {
        counts[status] = list.filter(d => d.status === status).length;
    });
    return counts;
}

async function updateDesignStatus(id, nextStatus) {
    if (!DESIGN_STATUSES.includes(nextStatus)) return false;
    const current = state.designs.find(item => String(item.id) === String(id));
    if (!current) return false;
    const previousStatus = current.status;
    try {
        const updated = await updateDesignOnServer(id, { ...normalizeDesign(current), status: nextStatus });
        state.designs = state.designs.map(item => String(item.id) === String(id) ? (updated || { ...current, status: nextStatus }) : item);
        renderDesigns();
        showAdminToast(`Estado del diseño actualizado a "${nextStatus}".`, "success", 3000);
        return true;
    } catch (error) {
        console.error("No se pudo actualizar el estado del diseño.", error);
        state.designs = state.designs.map(item => String(item.id) === String(id) ? { ...current, status: previousStatus } : item);
        renderDesigns();
        showAdminToast(error.message || "No se pudo actualizar el estado del diseño en el servidor.", "error", 4000);
        return false;
    }
}

function renderDesigns() {
    const container = document.getElementById("designs-list");
    if (!container) return;
    const normalizedDesigns = state.designs.map(normalizeDesign).filter(Boolean);
    const categories = getUniqueDesignCategories(normalizedDesigns);
    populateDesignCategoriesDatalist();
    const filter = document.getElementById("design-category-filter");
    const selected = filter ? filter.value : "all";
    if (filter) {
        filter.replaceChildren(new Option("Todas", "all"));
        categories.forEach(category => filter.add(new Option(category, category)));
        const matchedSelected = selected === "all"
            ? "all"
            : (categories.find(cat => normalizeText(cat) === normalizeText(selected)) || "all");
        filter.value = matchedSelected;
    }
    const categoryFiltered = normalizedDesigns.filter(design =>
        (!filter || filter.value === "all" || normalizeText(design.category) === normalizeText(filter.value))
        && matchesSearch([design.name, design.category, design.status, design.notes, design.productName])
    );

    const statusCounts = getDesignStatusCounts(categoryFiltered);
    const pillsWrap = document.getElementById("design-status-pills");
    if (pillsWrap) {
        pillsWrap.querySelectorAll("[data-design-status-filter]").forEach(btn => {
            const key = btn.dataset.designStatusFilter || "all";
            const active = state.designStatusFilter === key;
            btn.classList.toggle("is-active", active);
            btn.setAttribute("aria-pressed", String(active));
            const countEl = btn.querySelector("[data-design-status-count]");
            if (countEl && Object.prototype.hasOwnProperty.call(statusCounts, key)) {
                countEl.textContent = String(statusCounts[key]);
            }
        });
    }

    const designs = categoryFiltered.filter(design =>
        state.designStatusFilter === "all" || design.status === state.designStatusFilter
    );
    document.getElementById("design-count").textContent = `${designs.length} ${designs.length === 1 ? "diseño" : "diseños"}`;
    container.replaceChildren();
    if (!designs.length) {
        container.appendChild(createEmptyState(
            normalizedDesigns.length ? "Sin coincidencias" : "Biblioteca vacía",
            normalizedDesigns.length
                ? "Prueba con otro estado, categoría o término de búsqueda."
                : "Agrega artes de referencia para relacionarlos con tus productos.",
            false
        ));
        return;
    }
    const fragment = document.createDocumentFragment();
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
        if (isDesignImageAvailable(design)) {
            const image = document.createElement("img");
            image.src = getProductImageUrl(design.image);
            image.alt = design.name;
            image.loading = "lazy";
            image.decoding = "async";
            image.addEventListener("error", () => {
                preview.replaceChildren(createDesignImageFallbackElement({ broken: true }));
            }, { once: true });
            preview.appendChild(image);
        } else {
            preview.appendChild(createDesignImageFallbackElement({ broken: false }));
        }

        const copy = document.createElement("div");
        copy.className = "design-card-copy";
        const title = document.createElement("strong");
        title.textContent = design.name;
        title.title = design.name;
        const category = document.createElement("span");
        category.textContent = design.category;
        const association = document.createElement("small");
        association.textContent = design.productName ? `Producto: ${design.productName}` : "Sin producto asociado";
        copy.append(title, category, association);

        const hasExternalLink = Boolean(design.externalUrl && /^https?:\/\//i.test(design.externalUrl));
        if (hasExternalLink && !isDirectImageUrl(design.externalUrl)) {
            const extBadge = document.createElement("span");
            extBadge.className = "design-external-badge";
            extBadge.innerHTML = '<i class="fa-solid fa-link" aria-hidden="true"></i> Enlace externo';
            copy.appendChild(extBadge);
        }

        const statusSelect = document.createElement("select");
        statusSelect.className = `design-status-select is-${normalizeText(design.status).replace(/\s+/g, "-")}`;
        statusSelect.dataset.designStatus = design.id;
        statusSelect.setAttribute("aria-label", `Estado de ${design.name}`);
        DESIGN_STATUSES.forEach(st => {
            const opt = document.createElement("option");
            opt.value = st;
            opt.textContent = st;
            opt.selected = st === design.status;
            statusSelect.appendChild(opt);
        });
        statusSelect.addEventListener("click", event => event.stopPropagation());
        copy.appendChild(statusSelect);

        if (design.notes) {
            const note = document.createElement("p");
            note.textContent = design.notes;
            copy.appendChild(note);
        }

        const actionsRow = document.createElement("div");
        actionsRow.className = "design-card-actions";
        const view = document.createElement("button");
        view.type = "button";
        view.className = "button button-secondary design-card-view";
        view.dataset.action = "view-design";
        view.dataset.id = design.id;
        view.textContent = "Ver";

        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "button button-secondary design-card-edit";
        edit.dataset.action = "edit-design";
        edit.dataset.id = design.id;
        edit.textContent = "Editar";

        actionsRow.append(view, edit);
        const safeExternalUrl = hasExternalLink && typeof window.sanitizeUrl === "function"
            ? window.sanitizeUrl(design.externalUrl, { allowDataImage: false, allowRelative: false, fallback: "" })
            : (hasExternalLink && /^https?:\/\//i.test(String(design.externalUrl || "").trim()) ? String(design.externalUrl).trim() : "");
        if (safeExternalUrl) {
            const openLink = document.createElement("a");
            openLink.className = "button button-secondary design-card-link";
            openLink.href = safeExternalUrl;
            openLink.target = "_blank";
            openLink.rel = "noopener noreferrer";
            openLink.innerHTML = '<i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i> Abrir enlace';
            openLink.addEventListener("click", event => event.stopPropagation());
            actionsRow.appendChild(openLink);
        }

        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "table-action is-danger";
        remove.dataset.action = "delete-design";
        remove.dataset.id = design.id;
        remove.textContent = "Eliminar";

        actionsRow.appendChild(remove);
        copy.appendChild(actionsRow);
        card.append(preview, copy);
        fragment.appendChild(card);
    });
    container.appendChild(fragment);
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

function getInventoryIconClass(name) {
    const key = normalizeText(name);
    if (/hoja|papel|\ba4\b/.test(key)) return "fa-solid fa-file-lines";
    if (/polo|polera|bod(y|ie)|camiseta|casaca|pijama|gorro|gorra|prenda/.test(key)) return "fa-solid fa-shirt";
    if (/taza|mug|tomatodo|termo|botella|vaso/.test(key)) return "fa-solid fa-mug-hot";
    if (/cojin|almohada|funda|tela/.test(key)) return "fa-solid fa-couch";
    if (/llavero|esfera|rompecabeza|puzzle|caja|bolsa|pin|chapa/.test(key)) return "fa-solid fa-key";
    if (/tinta|sublim|vinil|dtf|cinta|rollo/.test(key)) return "fa-solid fa-file-lines";
    return "fa-solid fa-box-open";
}

function getInventoryStockLevel(item) {
    const stock = Number(item?.stock) || 0;
    const min = Math.max(0, Number(item?.minimum) || 0);
    if (stock <= min) {
        return {
            tone: "low",
            label: stock <= 0 ? "Agotado" : "Stock bajo",
            percent: min > 0 ? Math.min(100, Math.round((stock / (min * 3)) * 100)) : 0
        };
    }
    if (min > 0 && stock <= min * 2) {
        return {
            tone: "warning",
            label: "Por reponer",
            percent: Math.min(100, Math.round((stock / (min * 3)) * 100))
        };
    }
    return {
        tone: "healthy",
        label: "Disponible",
        percent: min > 0 ? Math.min(100, Math.max(66, Math.round((stock / (min * 3)) * 100))) : 100
    };
}

async function adjustInventoryStock(id, delta) {
    const current = state.inventory.find(entry => String(entry.id) === String(id));
    if (!current) return;
    const currentStock = Math.max(0, Number(current.stock) || 0);
    const nextStock = Math.max(0, Number((currentStock + delta).toFixed(2)));
    if (nextStock === currentStock) return;
    const updated = { ...current, stock: nextStock };
    const inventory = state.inventory.map(entry => String(entry.id) === String(id) ? updated : entry);
    if (!persistERPData({ inventory })) return;
    populateInventorySelectors();
    if (state.apiStatus !== "offline") {
        await saveInventoryItemToServer(updated, { silent: true }).catch(error => {
            console.warn("No se pudo sincronizar el ajuste rápido de inventario:", error);
        });
    }
}

async function deleteInventoryItem(id) {
    const target = state.inventory.find(entry => String(entry.id) === String(id));
    if (!target) return;
    const inventory = state.inventory.filter(entry => String(entry.id) !== String(id));
    const cleanedRecipes = {};
    Object.entries(state.productRecipes || {}).forEach(([productId, recipe]) => {
        if (!recipe || typeof recipe !== "object") return;
        cleanedRecipes[productId] = String(recipe.baseId || "") === String(id)
            ? { ...recipe, baseId: "" }
            : recipe;
    });
    if (!persistERPData({ inventory, productRecipes: cleanedRecipes })) return;
    populateInventorySelectors();
    if (state.apiStatus !== "offline" && /^\d+$/.test(String(target.id))) {
        try {
            await fetchAdmin(`/api/inventario/${target.id}`, { method: "DELETE" });
        } catch (error) {
            console.warn("No se pudo eliminar el insumo en el servidor:", error);
        }
    }
}

function renderInventory() {
    const container = document.getElementById("inventory-list");
    if (!container) return;
    container.replaceChildren();

    const allItems = state.inventory;
    const lowItems = allItems.filter(isLowStock);
    const availableItems = allItems.filter(item => !isLowStock(item));

    const totalEl = document.getElementById("inventory-total-count");
    const availEl = document.getElementById("inventory-available-count");
    const lowEl = document.getElementById("inventory-low-count");
    if (totalEl) totalEl.textContent = String(allItems.length);
    if (availEl) availEl.textContent = String(availableItems.length);
    if (lowEl) lowEl.textContent = String(lowItems.length);

    const localQuery = normalizeText(state.inventorySearch);
    const searched = allItems.filter(item => {
        if (!matchesSearch([item.name])) return false;
        if (localQuery && !normalizeText(item.name).includes(localQuery)) return false;
        return true;
    });

    const filterCounts = {
        all: searched.length,
        low: searched.filter(isLowStock).length,
        available: searched.filter(item => !isLowStock(item)).length
    };
    document.querySelectorAll("[data-inventory-filter]").forEach(btn => {
        const key = btn.dataset.inventoryFilter || "all";
        const active = key === state.inventoryFilter;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", String(active));
        const countEl = btn.querySelector("[data-inventory-filter-count]");
        if (countEl && Object.prototype.hasOwnProperty.call(filterCounts, key)) {
            countEl.textContent = String(filterCounts[key]);
        }
    });

    const filtered = searched.filter(item => {
        if (state.inventoryFilter === "low") return isLowStock(item);
        if (state.inventoryFilter === "available") return !isLowStock(item);
        return true;
    });

    const resultCountEl = document.getElementById("inventory-result-count");
    if (resultCountEl) {
        resultCountEl.textContent = `${filtered.length} ${filtered.length === 1 ? "insumo" : "insumos"}`;
    }

    const alert = document.getElementById("inventory-alert");
    if (alert) {
        alert.hidden = lowItems.length === 0;
        alert.textContent = lowItems.length
            ? `${lowItems.length} insumo${lowItems.length === 1 ? "" : "s"} con stock igual o menor al mínimo: ${lowItems.map(item => item.name).join(", ")}.`
            : "";
    }

    if (!filtered.length) {
        container.appendChild(createEmptyState(
            allItems.length ? "Sin insumos en este filtro" : "Aún no hay insumos registrados",
            allItems.length ? "Prueba con otro estado o término de búsqueda." : "Agrega tu primer insumo para controlar el stock del taller.",
            false
        ));
        renderInventorySummary();
        return;
    }

    filtered.forEach(item => {
        const level = getInventoryStockLevel(item);
        const card = document.createElement("article");
        card.className = `inventory-card inventory-card-v2 level-${level.tone}${level.tone === "low" ? " is-low" : ""}`;

        const topRow = document.createElement("div");
        topRow.className = "inv-card-top";

        const lead = document.createElement("div");
        lead.className = "inv-card-lead";

        const icon = document.createElement("span");
        icon.className = `inv-card-icon level-${level.tone}`;
        icon.innerHTML = `<i class="${getInventoryIconClass(item.name)}" aria-hidden="true"></i>`;

        const titleWrap = document.createElement("div");
        titleWrap.className = "inv-card-title-wrap";
        const name = document.createElement("strong");
        name.className = "inv-card-name";
        name.textContent = item.name;
        name.title = item.name;
        titleWrap.appendChild(name);
        lead.append(icon, titleWrap);

        const badge = document.createElement("span");
        badge.className = `inv-status-pill level-${level.tone}`;
        badge.textContent = level.label;

        topRow.append(lead, badge);

        const metrics = document.createElement("div");
        metrics.className = "inv-card-metrics";
        const stockRow = document.createElement("div");
        stockRow.className = "inv-stock-row";
        const stockVal = document.createElement("strong");
        stockVal.className = "inv-stock-value";
        stockVal.textContent = `${item.stock} uds.`;
        const minLabel = document.createElement("span");
        minLabel.className = "inv-min-label";
        minLabel.textContent = `Mínimo: ${item.minimum}`;
        stockRow.append(stockVal, minLabel);

        const track = document.createElement("div");
        track.className = "inv-progress-track";
        const fill = document.createElement("span");
        fill.className = `inv-progress-fill level-${level.tone}`;
        const visualPct = item.stock > 0 ? Math.max(8, level.percent) : 0;
        fill.style.width = `${visualPct}%`;
        track.appendChild(fill);
        metrics.append(stockRow, track);

        const footer = document.createElement("div");
        footer.className = "inv-card-footer";

        const stepper = document.createElement("div");
        stepper.className = "inv-quick-stepper";
        const minusBtn = document.createElement("button");
        minusBtn.type = "button";
        minusBtn.className = "inv-step-btn";
        minusBtn.disabled = Number(item.stock) <= 0;
        minusBtn.setAttribute("aria-label", `Restar 1 unidad a ${item.name}`);
        minusBtn.textContent = "−1";
        minusBtn.addEventListener("click", () => adjustInventoryStock(item.id, -1));

        const plusBtn = document.createElement("button");
        plusBtn.type = "button";
        plusBtn.className = "inv-step-btn is-plus";
        plusBtn.setAttribute("aria-label", `Sumar 1 unidad a ${item.name}`);
        plusBtn.textContent = "+1";
        plusBtn.addEventListener("click", () => adjustInventoryStock(item.id, 1));
        stepper.append(minusBtn, plusBtn);

        const actions = document.createElement("div");
        actions.className = "inv-card-actions";
        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "inv-action-btn";
        editBtn.dataset.action = "edit-inventory";
        editBtn.dataset.id = item.id;
        editBtn.innerHTML = '<i class="fa-regular fa-pen-to-square" aria-hidden="true"></i> Editar';

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "inv-action-btn is-delete";
        delBtn.setAttribute("aria-label", `Eliminar ${item.name}`);
        delBtn.innerHTML = '<i class="fa-regular fa-trash-can" aria-hidden="true"></i>';
        let confirmingDelete = false;
        let confirmTimer = null;
        delBtn.addEventListener("click", () => {
            if (!confirmingDelete) {
                confirmingDelete = true;
                delBtn.classList.add("is-confirming");
                delBtn.textContent = "¿Borrar?";
                confirmTimer = window.setTimeout(() => {
                    confirmingDelete = false;
                    delBtn.classList.remove("is-confirming");
                    delBtn.innerHTML = '<i class="fa-regular fa-trash-can" aria-hidden="true"></i>';
                }, 3200);
                return;
            }
            if (confirmTimer) window.clearTimeout(confirmTimer);
            deleteInventoryItem(item.id);
        });

        actions.append(editBtn, delBtn);
        footer.append(stepper, actions);

        card.append(topRow, metrics, footer);
        container.appendChild(card);
    });
    renderInventorySummary();
}

function isDateInReportRange(dateValue, rangeKey = state.reportRange) {
    if (!rangeKey || rangeKey === "all") return true;
    const dateKey = getPeruDateKey(dateValue);
    if (!dateKey) return false;
    const todayKey = getPeruDateKey(new Date());
    if (rangeKey === "today") {
        return dateKey === todayKey;
    }
    if (rangeKey === "7d") {
        const [y, m, d] = todayKey.split("-").map(Number);
        const startDate = new Date(Date.UTC(y, m - 1, d - 6));
        const startKey = startDate.toISOString().slice(0, 10);
        return dateKey >= startKey && dateKey <= todayKey;
    }
    if (rangeKey === "month") {
        return dateKey.slice(0, 7) === todayKey.slice(0, 7);
    }
    return true;
}

function renderReportDistribution(totals) {
    const bar = document.getElementById("report-dist-bar");
    const legend = document.getElementById("report-dist-legend");
    const summary = document.getElementById("report-dist-summary");
    if (!bar || !legend) return;
    bar.replaceChildren();
    legend.replaceChildren();

    const positiveProfit = totals.profit !== null ? Math.max(0, totals.profit) : 0;
    const costs = Math.max(0, totals.costs || 0);
    const expenses = Math.max(0, totals.expenses || 0);
    const totalBase = positiveProfit + costs + expenses;

    if (totalBase <= 0) {
        if (summary) summary.textContent = "Sin movimientos en el período";
        const emptySeg = document.createElement("span");
        emptySeg.className = "report-dist-empty";
        bar.appendChild(emptySeg);
        return;
    }

    const segments = [
        { label: "Ganancia real", amount: positiveProfit, pct: (positiveProfit / totalBase) * 100, cls: "seg-profit" },
        { label: "Costos de producción", amount: costs, pct: (costs / totalBase) * 100, cls: "seg-costs" },
        { label: "Gastos operativos", amount: expenses, pct: (expenses / totalBase) * 100, cls: "seg-expenses" }
    ];

    if (summary) {
        summary.textContent = `Base distribuida: ${formatCurrency(totalBase)}`;
    }

    segments.forEach(seg => {
        if (seg.pct > 0) {
            const part = document.createElement("span");
            part.className = `report-dist-seg ${seg.cls}`;
            part.style.width = `${seg.pct.toFixed(2)}%`;
            part.title = `${seg.label}: ${formatCurrency(seg.amount)} (${Math.round(seg.pct)}%)`;
            bar.appendChild(part);
        }
        const item = document.createElement("div");
        item.className = "report-dist-legend-item";
        const dot = document.createElement("span");
        dot.className = `report-dist-dot ${seg.cls}`;
        const text = document.createElement("span");
        text.textContent = `${seg.label}: `;
        const val = document.createElement("strong");
        val.textContent = `${Math.round(seg.pct)}% (${formatCurrency(seg.amount)})`;
        item.append(dot, text, val);
        legend.appendChild(item);
    });
}

function renderReportTopProducts(financialOrders) {
    const container = document.getElementById("report-top-products");
    if (!container) return;
    container.replaceChildren();
    const rankingMap = new Map();
    financialOrders.forEach(order => {
        (Array.isArray(order.items) ? order.items : []).forEach(item => {
            const name = String(item?.productName || "Producto personalizado").trim();
            const key = normalizeText(name) || "producto";
            const qty = Number(item?.quantity) || 1;
            const rev = (Number(item?.unitPrice) || 0) * qty;
            const catalogMatch = state.products.find(p =>
                (item?.productId && String(p?.id) === String(item.productId)) ||
                normalizeText(p?.nombre) === key
            );
            const resolvedImage = String(item?.image || catalogMatch?.imagen || "").trim();
            const current = rankingMap.get(key) || { name, units: 0, revenue: 0, image: "" };
            current.units += qty;
            current.revenue = Number((current.revenue + rev).toFixed(2));
            if (!current.image && resolvedImage) current.image = resolvedImage;
            rankingMap.set(key, current);
        });
    });

    const ranked = [...rankingMap.values()]
        .sort((a, b) => (b.units !== a.units ? b.units - a.units : b.revenue - a.revenue))
        .slice(0, 6);

    if (!ranked.length) {
        container.appendChild(createInlineMessage("Sin ventas registradas en este período."));
        return;
    }

    const maxUnits = Math.max(...ranked.map(entry => entry.units), 1);
    ranked.forEach((entry, idx) => {
        const row = document.createElement("div");
        row.className = "report-rank-item";

        const head = document.createElement("div");
        head.className = "report-rank-head";
        const left = document.createElement("div");
        left.className = "report-rank-left";
        const pos = document.createElement("span");
        pos.className = `report-rank-pos${idx === 0 ? " is-top" : ""}`;
        pos.textContent = `#${idx + 1}`;

        let thumbEl;
        if (entry.image) {
            thumbEl = document.createElement("img");
            thumbEl.className = "report-rank-thumb";
            setImage(thumbEl, entry.image, entry.name);
        } else {
            thumbEl = document.createElement("span");
            thumbEl.className = "report-rank-thumb-fallback";
            thumbEl.setAttribute("aria-hidden", "true");
            thumbEl.innerHTML = '<i class="fa-solid fa-box-open"></i>';
        }

        const name = document.createElement("strong");
        name.className = "report-rank-name";
        name.textContent = entry.name;
        name.title = entry.name;
        left.append(pos, thumbEl, name);

        const meta = document.createElement("span");
        meta.className = "report-rank-meta";
        meta.textContent = `${entry.units} ${entry.units === 1 ? "ud." : "uds."} · ${formatCurrency(entry.revenue)}`;
        head.append(left, meta);

        const track = document.createElement("div");
        track.className = "report-rank-track";
        const fill = document.createElement("span");
        fill.className = "report-rank-fill";
        fill.style.width = `${Math.max(8, Math.round((entry.units / maxUnits) * 100))}%`;
        track.appendChild(fill);

        row.append(head, track);
        container.appendChild(row);
    });
}

function renderReports() {
    document.querySelectorAll("#report-range-pills [data-report-range]").forEach(btn => {
        const active = (btn.dataset.reportRange || "all") === state.reportRange;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", String(active));
    });

    const ordersInRange = state.orders.filter(order => isDateInReportRange(order.createdAt, state.reportRange));
    const recognizedInRange = getFinancialOrders(state.orders).filter(order => isDateInReportRange(getFinancialDate(order), state.reportRange));
    const expensesInRange = state.expenses.filter(expense => isDateInReportRange(expense.createdAt, state.reportRange));

    const totals = getFinancialTotals(ordersInRange, expensesInRange, recognizedInRange);
    document.getElementById("report-revenue").textContent = formatCurrency(totals.revenue);
    document.getElementById("report-costs").textContent = formatCurrency(totals.costs);
    document.getElementById("report-expenses").textContent = formatCurrency(totals.expenses);
    document.getElementById("report-profit").textContent = totals.profit === null ? "Pendiente" : formatCurrency(totals.profit);
    document.getElementById("report-receivable").textContent = formatCurrency(totals.receivable);

    const marginEl = document.getElementById("report-profit-margin");
    if (marginEl) {
        if (totals.profit !== null) {
            const marginPct = totals.revenue > 0 ? Math.round((totals.profit / totals.revenue) * 100) : 0;
            marginEl.textContent = `Margen: ${marginPct}%`;
            marginEl.classList.toggle("is-negative", marginPct < 0);
            marginEl.hidden = false;
        } else {
            marginEl.hidden = true;
        }
    }

    const completeness = document.getElementById("report-completeness-alert");
    completeness.hidden = totals.missingCosts === 0;
    completeness.textContent = totals.missingCosts
        ? `La ganancia real no se muestra hasta completar el costo de producción de ${totals.missingCosts} pedido${totals.missingCosts === 1 ? "" : "s"}. Puedes registrarlo desde Ventas.`
        : "";

    renderReportDistribution(totals);

    const expensesList = document.getElementById("expenses-list");
    expensesList.replaceChildren();
    if (!expensesInRange.length) {
        expensesList.appendChild(createInlineMessage(
            state.expenses.length
                ? "No hay gastos operativos registrados en este período."
                : "Aún no se registran gastos operativos."
        ));
    } else {
        [...expensesInRange].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).forEach(expense => {
            const row = document.createElement("article");
            row.className = "expense-row expense-row-v2";

            const dateBadge = document.createElement("span");
            dateBadge.className = "expense-date-badge";
            dateBadge.textContent = formatDate(expense.createdAt);

            const copy = document.createElement("div");
            copy.className = "expense-row-copy";
            const description = document.createElement("strong");
            description.textContent = expense.description;
            const categoryTag = document.createElement("span");
            categoryTag.className = "expense-category-tag";
            categoryTag.textContent = expense.category || expense.note || "Operativo";
            copy.append(description, categoryTag);

            const amount = document.createElement("b");
            amount.className = "expense-amount-val";
            amount.textContent = formatCurrency(expense.amount);

            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "inv-action-btn is-delete";
            remove.dataset.action = "delete-expense";
            remove.dataset.id = expense.id;
            remove.setAttribute("aria-label", `Eliminar gasto ${expense.description}`);
            remove.innerHTML = '<i class="fa-regular fa-trash-can" aria-hidden="true"></i>';

            row.append(dateBadge, copy, amount, remove);
            expensesList.appendChild(row);
        });
    }

    renderReportTopProducts(recognizedInRange);

    const alerts = document.getElementById("report-stock-alerts");
    alerts.replaceChildren();
    const lowItems = state.inventory.filter(isLowStock);
    if (!lowItems.length) {
        alerts.appendChild(createInlineMessage("Todo tu inventario está por encima del nivel mínimo."));
        return;
    }
    lowItems.forEach(item => {
        const level = getInventoryStockLevel(item);
        const row = document.createElement("div");
        row.className = "report-stock-alert-item";

        const head = document.createElement("div");
        head.className = "report-stock-alert-head";
        const name = document.createElement("strong");
        name.textContent = item.name;
        const meta = document.createElement("div");
        meta.className = "report-stock-alert-meta";
        const stock = document.createElement("span");
        stock.textContent = `${item.stock} / ${item.minimum} uds.`;
        const badge = document.createElement("span");
        badge.className = "inv-status-pill level-low";
        badge.textContent = level.label;
        meta.append(stock, badge);
        head.append(name, meta);

        const track = document.createElement("div");
        track.className = "inv-progress-track";
        const fill = document.createElement("span");
        fill.className = "inv-progress-fill level-low";
        fill.style.width = `${item.stock > 0 ? Math.max(8, level.percent) : 0}%`;
        track.appendChild(fill);

        row.append(head, track);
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

const EXCEL_CURRENCY_FORMAT = '"S/" #,##0.00';
const EXCEL_PERCENT_FORMAT = "0.0%";
const EXCEL_THIN_BORDER = {
    top: { style: "thin", color: { argb: "FFE2E8F0" } },
    left: { style: "thin", color: { argb: "FFE2E8F0" } },
    bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
    right: { style: "thin", color: { argb: "FFE2E8F0" } }
};
const EXCEL_HEADER_BORDER = {
    top: { style: "medium", color: { argb: "FF334155" } },
    left: { style: "thin", color: { argb: "FF475569" } },
    bottom: { style: "medium", color: { argb: "FFD97706" } },
    right: { style: "thin", color: { argb: "FF475569" } }
};
const EXCEL_TOTAL_BORDER = {
    top: { style: "double", color: { argb: "FF334155" } },
    left: { style: "thin", color: { argb: "FFE2E8F0" } },
    bottom: { style: "medium", color: { argb: "FFD97706" } },
    right: { style: "thin", color: { argb: "FFE2E8F0" } }
};

let cachedExcelLogoAsset = undefined;

async function loadExcelBrandLogo() {
    if (cachedExcelLogoAsset !== undefined) return cachedExcelLogoAsset;
    try {
        const logoUrl = new URL("assets/logo-subli-inca.webp", window.location.href).href;
        const response = await fetch(logoUrl);
        if (!response.ok) throw new Error("No se pudo cargar el logotipo.");
        const blob = await response.blob();
        const objectUrl = URL.createObjectURL(blob);
        try {
            const img = await new Promise((resolve, reject) => {
                const image = new Image();
                image.onload = () => resolve(image);
                image.onerror = reject;
                image.src = objectUrl;
            });
            const naturalW = img.naturalWidth || 320;
            const naturalH = img.naturalHeight || 92;
            const targetW = 320;
            const targetH = Math.max(40, Math.round((naturalH / naturalW) * targetW));
            const canvas = document.createElement("canvas");
            canvas.width = targetW;
            canvas.height = targetH;
            const ctx = canvas.getContext("2d");
            if (!ctx) throw new Error("Canvas no disponible.");
            ctx.drawImage(img, 0, 0, targetW, targetH);
            const dataUrl = canvas.toDataURL("image/png");
            cachedExcelLogoAsset = {
                base64: dataUrl,
                width: 146,
                height: Math.round((targetH / targetW) * 146)
            };
        } finally {
            URL.revokeObjectURL(objectUrl);
        }
    } catch {
        cachedExcelLogoAsset = null;
    }
    return cachedExcelLogoAsset;
}

function getReportRangeLabel(rangeKey = state.reportRange) {
    if (rangeKey === "month") return "Este mes";
    if (rangeKey === "7d") return "Últimos 7 días";
    if (rangeKey === "today") return "Hoy";
    return "Todo el historial";
}

function getActiveExportUserLabel() {
    if (typeof resolveOwnerProfile === "function") {
        const profile = resolveOwnerProfile(state.activeUser);
        return profile.displayName === "equipo SUBLI-INCA" ? "Equipo SUBLI-INCA" : profile.displayName;
    }
    return state.activeUser || "Equipo SUBLI-INCA";
}

function getExportTimestampLabel() {
    return new Date().toLocaleString("es-PE", {
        timeZone: PERU_TIMEZONE,
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true
    });
}

function getOrderPaymentExportState(order) {
    const total = Number(order.total || 0);
    const paid = Number(order.advance || 0);
    if (order.status === "Cancelado") return "Cancelado";
    if (total <= 0 || paid >= total - 0.01) return "Pagado";
    if (paid > 0) return "Adelanto";
    return "Por cobrar";
}

function styleExcelStatusBadge(cell, statusText) {
    const key = normalizeText(statusText);
    let color = "FF475569";
    if (key === "entregado" || key === "pagado" || key === "terminado") {
        color = "FF15803D";
    } else if (key === "pendiente" || key === "diseno" || key === "produccion" || key === "adelanto") {
        color = "FFB45309";
    } else if (key === "por cobrar" || key === "cancelado") {
        color = "FFB91C1C";
    }
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: color } };
    cell.alignment = { vertical: "middle", horizontal: "center" };
}

function applyExcelExecutiveHeader(workbook, sheet, lastColLetter, title, subtitle, logoAsset) {
    const lastColNum = sheet.getColumn(lastColLetter).number;
    const textStartCol = logoAsset ? "B" : "A";

    for (let rowNum = 1; rowNum <= 3; rowNum++) {
        for (let col = 1; col <= lastColNum; col++) {
            const cell = sheet.getRow(rowNum).getCell(col);
            cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E293B" } };
            if (rowNum === 3) {
                cell.border = { bottom: { style: "medium", color: { argb: "FFD97706" } } };
            }
        }
    }

    if (logoAsset) {
        sheet.mergeCells("A1:A3");
        const imageId = workbook.addImage({
            base64: logoAsset.base64,
            extension: "png"
        });
        sheet.addImage(imageId, {
            tl: { col: 0.14, row: 0.34 },
            ext: { width: logoAsset.width, height: logoAsset.height }
        });
    }

    sheet.mergeCells(`${textStartCol}1:${lastColLetter}1`);
    const titleCell = sheet.getCell(`${textStartCol}1`);
    titleCell.value = title;
    titleCell.font = { name: "Calibri", size: 14, bold: true, color: { argb: "FFFFFFFF" } };
    titleCell.alignment = { vertical: "bottom", horizontal: "left", indent: 1 };
    sheet.getRow(1).height = 24;

    sheet.mergeCells(`${textStartCol}2:${lastColLetter}2`);
    const subCell = sheet.getCell(`${textStartCol}2`);
    subCell.value = subtitle;
    subCell.font = { name: "Calibri", size: 9.5, color: { argb: "FFCBD5E1" } };
    subCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    sheet.getRow(2).height = 19;

    sheet.mergeCells(`${textStartCol}3:${lastColLetter}3`);
    const taglineCell = sheet.getCell(`${textStartCol}3`);
    taglineCell.value = "DISEÑA · PERSONALIZA · DESTACA";
    taglineCell.font = { name: "Calibri", size: 9, bold: true, color: { argb: "FFFBBF24" } };
    taglineCell.alignment = { vertical: "top", horizontal: "left", indent: 1 };
    sheet.getRow(3).height = 19;
}

function applyExcelSummaryCard(sheet, startCol, endCol, labelRow, valueRow, label, value, { numFmt = null, valueColorArgb = "FF1E293B" } = {}) {
    sheet.mergeCells(`${startCol}${labelRow}:${endCol}${labelRow}`);
    sheet.mergeCells(`${startCol}${valueRow}:${endCol}${valueRow}`);

    const borderSide = { style: "thin", color: { argb: "FFCBD5E1" } };
    const startIdx = sheet.getColumn(startCol).number;
    const endIdx = sheet.getColumn(endCol).number;
    for (let col = startIdx; col <= endIdx; col++) {
        const topCell = sheet.getRow(labelRow).getCell(col);
        const botCell = sheet.getRow(valueRow).getCell(col);
        topCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
        botCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
        topCell.border = {
            top: borderSide,
            left: col === startIdx ? borderSide : undefined,
            right: col === endIdx ? borderSide : undefined
        };
        botCell.border = {
            bottom: borderSide,
            left: col === startIdx ? borderSide : undefined,
            right: col === endIdx ? borderSide : undefined
        };
    }

    const lCell = sheet.getCell(`${startCol}${labelRow}`);
    lCell.value = label;
    lCell.font = { name: "Calibri", size: 8.5, bold: true, color: { argb: "FF64748B" } };
    lCell.alignment = { vertical: "bottom", horizontal: "center" };

    const vCell = sheet.getCell(`${startCol}${valueRow}`);
    vCell.value = value;
    vCell.font = { name: "Calibri", size: 13, bold: true, color: { argb: valueColorArgb } };
    vCell.alignment = { vertical: "middle", horizontal: "center" };
    if (numFmt) vCell.numFmt = numFmt;
}

function applyExcelOuterTableBorder(sheet, startRow, endRow, startCol, endCol, colorArgb = "FF64748B") {
    const outer = { style: "medium", color: { argb: colorArgb } };
    for (let r = startRow; r <= endRow; r++) {
        const row = sheet.getRow(r);
        for (let c = startCol; c <= endCol; c++) {
            const isTop = r === startRow;
            const isBottom = r === endRow;
            const isLeft = c === startCol;
            const isRight = c === endCol;
            if (!isTop && !isBottom && !isLeft && !isRight) continue;
            const cell = row.getCell(c);
            const current = cell.border || {};
            cell.border = {
                top: isTop ? outer : current.top,
                bottom: isBottom ? outer : current.bottom,
                left: isLeft ? outer : current.left,
                right: isRight ? outer : current.right
            };
        }
    }
}

function applyAutoColumnWidths(sheet, headers, dataRows, { minWidths = {}, maxWidths = {} } = {}) {
    headers.forEach((header, index) => {
        let maxDataLen = 0;
        dataRows.forEach(row => {
            const raw = row[index];
            const str = raw == null ? "" : String(raw);
            str.split("\n").forEach(line => {
                if (line.length > maxDataLen) maxDataLen = line.length;
            });
        });
        const minW = minWidths[index] ?? 14;
        const maxW = maxWidths[index] ?? 44;
        const computed = Math.max(header.length + 7, maxDataLen + 4, minW);
        sheet.getColumn(index + 1).width = Math.min(maxW, computed);
    });
}

function formatCompactOrderSummary(items) {
    const list = Array.isArray(items) ? items : [];
    if (!list.length) return "Sin detalle";
    const visible = list.slice(0, 2).map(item => `${item.productName || "Producto"} ×${Number(item.quantity || 1)}`);
    const extra = list.length - visible.length;
    return extra > 0 ? `${visible.join(", ")} (+${extra} más)` : visible.join(", ");
}

function formatCompactClientHistory(history) {
    const list = Array.isArray(history) ? history : [];
    if (!list.length) return "Sin historial";
    const visible = list.slice(0, 2).map(entry => {
        const clean = String(entry.items || "").replace(/\s*x\s*/gi, " ×").trim();
        return clean || `#${entry.code}`;
    });
    const extra = list.length - visible.length;
    return extra > 0 ? `${visible.join(", ")} (+${extra} más)` : visible.join(", ");
}

async function downloadExcelWorkbook(workbook, filename) {
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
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

async function exportReportExcel() {
    if (!window.ExcelJS) {
        exportReportCSV();
        showAdminToast("Sin conexión a ExcelJS; se descargó respaldo en CSV.", "warning");
        return;
    }

    try {
        const orders = state.orders
            .filter(order => order && isDateInReportRange(order.createdAt, state.reportRange))
            .sort((a, b) => {
                const aCancelled = a.status === "Cancelado" ? 1 : 0;
                const bCancelled = b.status === "Cancelado" ? 1 : 0;
                if (aCancelled !== bCancelled) return aCancelled - bCancelled;
                return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
            });

        const logoAsset = await loadExcelBrandLogo();
        const workbook = new window.ExcelJS.Workbook();
        workbook.creator = "SUBLI-INCA";
        workbook.created = new Date();
        workbook.calcProperties = { fullCalcOnLoad: true };
        const sheet = workbook.addWorksheet("Reporte Ventas", {
            views: [{ state: "frozen", ySplit: 8, showGridLines: false }]
        });

        applyExcelExecutiveHeader(
            workbook,
            sheet,
            "L",
            "SUBLI-INCA · Reporte de Ventas y Rentabilidad",
            `Período: ${getReportRangeLabel(state.reportRange)}  ·  Exportado: ${getExportTimestampLabel()}  ·  Usuario: ${getActiveExportUserLabel()}`,
            logoAsset
        );

        sheet.getRow(4).height = 10;
        sheet.getRow(5).height = 19;
        sheet.getRow(6).height = 28;
        sheet.getRow(7).height = 10;

        const dataStartRow = 9;
        const dataEndRow = orders.length ? dataStartRow + orders.length - 1 : dataStartRow;

        const nonCancelledOrders = orders.filter(order => order.status !== "Cancelado");
        const totalFacturado = Number(nonCancelledOrders.reduce((sum, o) => sum + Number(o.total || 0), 0).toFixed(2));
        const totalCobrado = Number(nonCancelledOrders.reduce((sum, o) => sum + Math.min(Number(o.total || 0), Math.max(0, Number(o.advance || 0))), 0).toFixed(2));
        const totalPorCobrar = Number(Math.max(0, totalFacturado - totalCobrado).toFixed(2));
        const totalCosto = Number(nonCancelledOrders.reduce((sum, o) => sum + (o.costRecorded ? Number(o.productionCost || 0) : 0), 0).toFixed(2));
        const totalGanancia = Number((totalFacturado - totalCosto).toFixed(2));

        applyExcelSummaryCard(sheet, "A", "B", 5, 6, "TOTAL FACTURADO",
            orders.length ? { formula: `SUM(I${dataStartRow}:I${dataEndRow})`, result: totalFacturado } : 0,
            { numFmt: EXCEL_CURRENCY_FORMAT, valueColorArgb: "FF1E293B" });
        applyExcelSummaryCard(sheet, "C", "D", 5, 6, "TOTAL COBRADO",
            totalCobrado,
            { numFmt: EXCEL_CURRENCY_FORMAT, valueColorArgb: "FF15803D" });
        applyExcelSummaryCard(sheet, "E", "F", 5, 6, "POR COBRAR",
            { formula: "MAX(0,A6-C6)", result: totalPorCobrar },
            { numFmt: EXCEL_CURRENCY_FORMAT, valueColorArgb: totalPorCobrar > 0 ? "FFB91C1C" : "FF1E293B" });
        applyExcelSummaryCard(sheet, "G", "H", 5, 6, "COSTO TOTAL",
            orders.length ? { formula: `SUM(J${dataStartRow}:J${dataEndRow})`, result: totalCosto } : 0,
            { numFmt: EXCEL_CURRENCY_FORMAT, valueColorArgb: "FFB45309" });
        applyExcelSummaryCard(sheet, "I", "L", 5, 6, "GANANCIA NETA",
            orders.length ? { formula: `SUM(K${dataStartRow}:K${dataEndRow})`, result: totalGanancia } : 0,
            { numFmt: EXCEL_CURRENCY_FORMAT, valueColorArgb: totalGanancia >= 0 ? "FF15803D" : "FFB91C1C" });

        const headers = [
            "Fecha",
            "Código",
            "Origen",
            "Cliente",
            "Teléfono",
            "Detalle del Pedido",
            "Estado Taller",
            "Estado Pago",
            "Total (S/)",
            "Costo (S/)",
            "Ganancia (S/)",
            "Margen %"
        ];

        const headerRow = sheet.getRow(8);
        headerRow.height = 30;
        headers.forEach((text, index) => {
            const cell = headerRow.getCell(index + 1);
            cell.value = text;
            cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF334155" } };
            cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
            cell.alignment = { vertical: "middle", horizontal: index >= 8 ? "right" : (index === 6 || index === 7 ? "center" : "left") };
            cell.border = EXCEL_HEADER_BORDER;
        });

        sheet.autoFilter = { from: "A8", to: "L8" };

        const measuredRows = [];
        orders.forEach((order, idx) => {
            const rowNum = dataStartRow + idx;
            const row = sheet.getRow(rowNum);
            const isCancelled = order.status === "Cancelado";
            const totalVal = isCancelled ? 0 : Number(order.total || 0);
            const costVal = isCancelled ? 0 : (order.costRecorded ? Number(order.productionCost || 0) : 0);
            const profitVal = totalVal - costVal;
            const marginVal = totalVal > 0 ? profitVal / totalVal : 0;
            const paymentState = getOrderPaymentExportState(order);
            const dateStr = getOrderDateKey(order.createdAt);
            const detailText = formatCompactOrderSummary(order.items);

            measuredRows.push([
                dateStr,
                order.code || "",
                order.source || "Taller",
                order.customer || "",
                order.phone || "",
                detailText,
                order.status || "Pendiente",
                paymentState,
                `S/ ${totalVal.toFixed(2)}`,
                `S/ ${costVal.toFixed(2)}`,
                `S/ ${profitVal.toFixed(2)}`,
                `${(marginVal * 100).toFixed(1)}%`
            ]);

            row.values = [
                dateStr,
                order.code || "",
                order.source || "Taller",
                order.customer || "",
                order.phone || "",
                detailText,
                order.status || "Pendiente",
                paymentState,
                Number(totalVal.toFixed(2)),
                Number(costVal.toFixed(2)),
                { formula: `I${rowNum}-J${rowNum}`, result: Number(profitVal.toFixed(2)) },
                { formula: `IF(I${rowNum}>0,K${rowNum}/I${rowNum},0)`, result: marginVal }
            ];

            const zebraFill = idx % 2 === 1 ? "FFF8FAFC" : "FFFFFFFF";
            for (let col = 1; col <= 12; col++) {
                const cell = row.getCell(col);
                cell.font = { name: "Calibri", size: 10, color: { argb: isCancelled ? "FF94A3B8" : "FF1E293B" } };
                cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: zebraFill } };
                cell.border = EXCEL_THIN_BORDER;
                cell.alignment = { vertical: "middle", horizontal: col >= 9 ? "right" : "left" };
            }

            row.getCell(2).font = { name: "Calibri", size: 10, bold: true, color: { argb: isCancelled ? "FF94A3B8" : "FF0F172A" } };
            row.getCell(6).alignment = { vertical: "middle", horizontal: "left", wrapText: true };
            styleExcelStatusBadge(row.getCell(7), order.status || "Pendiente");
            styleExcelStatusBadge(row.getCell(8), paymentState);

            row.getCell(9).numFmt = EXCEL_CURRENCY_FORMAT;
            row.getCell(10).numFmt = EXCEL_CURRENCY_FORMAT;
            row.getCell(11).numFmt = EXCEL_CURRENCY_FORMAT;
            row.getCell(11).font = {
                name: "Calibri",
                size: 10,
                bold: !isCancelled,
                color: { argb: isCancelled ? "FF94A3B8" : (profitVal >= 0 ? "FF15803D" : "FFB91C1C") }
            };
            row.getCell(12).numFmt = EXCEL_PERCENT_FORMAT;

            row.height = 28;
        });

        const totalRowNum = orders.length ? dataEndRow + 1 : dataStartRow;
        const totalRow = sheet.getRow(totalRowNum);
        totalRow.height = 28;
        totalRow.getCell(1).value = "TOTALES";
        totalRow.getCell(6).value = `${nonCancelledOrders.length} activas · ${orders.length} totales`;
        totalRow.getCell(9).value = orders.length
            ? { formula: `SUM(I${dataStartRow}:I${dataEndRow})`, result: totalFacturado }
            : 0;
        totalRow.getCell(10).value = orders.length
            ? { formula: `SUM(J${dataStartRow}:J${dataEndRow})`, result: totalCosto }
            : 0;
        totalRow.getCell(11).value = orders.length
            ? { formula: `SUM(K${dataStartRow}:K${dataEndRow})`, result: totalGanancia }
            : 0;
        totalRow.getCell(12).value = {
            formula: `IF(I${totalRowNum}>0,K${totalRowNum}/I${totalRowNum},0)`,
            result: totalFacturado > 0 ? totalGanancia / totalFacturado : 0
        };

        for (let col = 1; col <= 12; col++) {
            const cell = totalRow.getCell(col);
            cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
            cell.font = { name: "Calibri", size: 10.5, bold: true, color: { argb: "FF0F172A" } };
            cell.border = EXCEL_TOTAL_BORDER;
            cell.alignment = { vertical: "middle", horizontal: col >= 9 ? "right" : "left" };
        }
        totalRow.getCell(9).numFmt = EXCEL_CURRENCY_FORMAT;
        totalRow.getCell(10).numFmt = EXCEL_CURRENCY_FORMAT;
        totalRow.getCell(11).numFmt = EXCEL_CURRENCY_FORMAT;
        totalRow.getCell(12).numFmt = EXCEL_PERCENT_FORMAT;

        applyExcelOuterTableBorder(sheet, 8, totalRowNum, 1, 12, "FF475569");

        applyAutoColumnWidths(sheet, headers, measuredRows, {
            minWidths: { 0: logoAsset ? 23 : 15, 5: 36, 6: 20, 7: 19, 8: 19, 9: 19, 10: 21, 11: 16 },
            maxWidths: { 3: 28, 5: 42 }
        });

        await downloadExcelWorkbook(workbook, `subli-inca-reporte-${getOrderDateKey(new Date())}.xlsx`);
        showAdminToast("Reporte Excel (.xlsx) descargado correctamente.");
    } catch (error) {
        console.error("Error al generar reporte Excel (.xlsx):", error);
        exportReportCSV();
        showAdminToast("No se pudo generar .xlsx; se descargó respaldo en CSV.", "warning");
    }
}

let adminToastTimer = null;
const inlineFeedbackTimers = new WeakMap();

function showInlineFormFeedback(element, text, tone = "success", durationMs = 3500) {
    if (!element) return;
    const prevTimer = inlineFeedbackTimers.get(element);
    if (prevTimer) {
        window.clearTimeout(prevTimer);
        inlineFeedbackTimers.delete(element);
    }
    element.classList.remove("is-success", "is-warning", "is-error");
    if (!text) {
        element.textContent = "";
        return;
    }
    element.textContent = text;
    element.classList.add(tone === "error" ? "is-error" : tone === "warning" ? "is-warning" : "is-success");
    if (tone !== "error" && durationMs > 0) {
        const timer = window.setTimeout(() => {
            element.textContent = "";
            element.classList.remove("is-success", "is-warning", "is-error");
            inlineFeedbackTimers.delete(element);
        }, durationMs);
        inlineFeedbackTimers.set(element, timer);
    }
}

function hideAdminToast() {
    if (window.__adminToastTimer) {
        window.clearTimeout(window.__adminToastTimer);
        window.__adminToastTimer = null;
    }
    const toast = document.getElementById("admin-toast");
    if (!toast) return;
    toast.classList.remove("is-visible");
    toast.classList.add("hidden");
    toast.hidden = true;
}

function showAdminToast(text, tone = "success", durationMs = 3000) {
    const toast = document.getElementById("admin-toast");
    if (!toast || !text) return;
    if (window.__adminToastTimer) {
        window.clearTimeout(window.__adminToastTimer);
        window.__adminToastTimer = null;
    }
    const iconClass = tone === "error"
        ? "fa-solid fa-circle-xmark"
        : tone === "warning"
            ? "fa-solid fa-triangle-exclamation"
            : "fa-solid fa-circle-check";
    toast.replaceChildren();
    const icon = document.createElement("i");
    icon.className = iconClass;
    icon.setAttribute("aria-hidden", "true");
    const label = document.createElement("span");
    label.textContent = text;
    toast.append(icon, label);
    toast.className = `admin-toast${tone === "warning" ? " is-warning" : tone === "error" ? " is-error" : " is-success"}`;
    toast.classList.remove("hidden");
    toast.hidden = false;
    void toast.offsetWidth;
    toast.classList.add("is-visible");
    window.__adminToastTimer = window.setTimeout(() => {
        hideAdminToast();
    }, durationMs);
}

function normalizeSettingsPhone(rawPhone) {
    const digits = String(rawPhone || "").replace(/\D/g, "");
    if (!digits) return "";
    if (/^9\d{8}$/.test(digits)) return `51${digits}`;
    if (/^519\d{8}$/.test(digits)) return digits;
    return "";
}

function getWhatsAppRoutingStatus(advisors = []) {
    const list = Array.isArray(advisors) ? advisors : [];
    const a1 = list[0] || { name: "Asesora 1", number: "", activo: false };
    const a2 = list[1] || { name: "Asesor 2", number: "", activo: false };
    const n1 = normalizeSettingsPhone(a1.number);
    const n2 = normalizeSettingsPhone(a2.number);
    const active1 = Boolean(a1.activo) && Boolean(n1);
    const active2 = Boolean(a2.activo) && Boolean(n2);

    if (active1 && active2) {
        if (n1 === n2) {
            return { label: "Aviso: ambos asesores tienen el mismo número", tone: "warning" };
        }
        return { label: "Reparto activo 50% / 50%", tone: "healthy" };
    }
    if (active1) {
        return { label: `100% ${a1.name || "Asesora 1"}`, tone: "info" };
    }
    if (active2) {
        return { label: `100% ${a2.name || "Asesor 2"}`, tone: "info" };
    }
    return { label: "Ambos pausados (respaldo Asesora 1)", tone: "warning" };
}

function normalizeWorkshopSettings(raw, base = DEFAULT_SETTINGS) {
    const businessName = String(raw?.businessName || "").trim();
    if (!businessName) return { error: "Ingresa un nombre comercial válido." };
    const hasThreshold = raw?.lowStockThreshold !== undefined && raw?.lowStockThreshold !== null && String(raw.lowStockThreshold).trim() !== "";
    const threshold = hasThreshold ? Number(raw.lowStockThreshold) : Number(base?.lowStockThreshold ?? DEFAULT_SETTINGS.lowStockThreshold);
    if (!Number.isFinite(threshold) || threshold < 0) {
        return { error: "El umbral de stock bajo debe ser un número igual o mayor que cero." };
    }
    const rawWhatsapp = raw?.whatsapp !== undefined ? String(raw.whatsapp || "").trim() : String(base?.whatsapp || "").trim();
    const normalizedWa = rawWhatsapp ? normalizeSettingsPhone(rawWhatsapp) : "";
    if (raw?.whatsapp !== undefined && rawWhatsapp && !normalizedWa) {
        return { error: "Ingresa un WhatsApp principal válido (9 dígitos o formato 519XXXXXXXX)." };
    }
    return {
        settings: {
            ...base,
            businessName,
            legalId: String(raw?.legalId ?? base?.legalId ?? "").trim(),
            businessAddress: String(raw?.businessAddress ?? base?.businessAddress ?? "").trim(),
            deliveryEstimate: String(raw?.deliveryEstimate ?? base?.deliveryEstimate ?? "").trim(),
            whatsapp: normalizedWa || rawWhatsapp,
            receiptMessage: String(raw?.receiptMessage ?? base?.receiptMessage ?? "").trim(),
            lowStockThreshold: Math.floor(threshold)
        }
    };
}

function validateBackupPayload(backup) {
    if (!backup || typeof backup !== "object" || Array.isArray(backup)
        || !Array.isArray(backup.orders) || !Array.isArray(backup.inventory)
        || !Array.isArray(backup.designs) || !Array.isArray(backup.expenses)
        || !Array.isArray(backup.movements)
        || !backup.settings || typeof backup.settings !== "object" || Array.isArray(backup.settings)) {
        return { error: "El archivo no contiene un respaldo SUBLI-INCA válido." };
    }
    const restoredThreshold = Number(backup.settings.lowStockThreshold);
    const settings = {
        ...DEFAULT_SETTINGS,
        ...backup.settings,
        lowStockThreshold: Number.isFinite(restoredThreshold)
            ? Math.max(0, Math.floor(restoredThreshold))
            : DEFAULT_SETTINGS.lowStockThreshold
    };
    if (typeof settings.businessName !== "string" || !settings.businessName.trim()) {
        return { error: "El respaldo contiene una configuración inválida." };
    }
    return { settings, backup };
}

function updateReceiptPreview() {
    const businessEl = document.getElementById("receipt-preview-business");
    const metaEl = document.getElementById("receipt-preview-meta");
    const advisorsEl = document.getElementById("receipt-preview-advisors");
    const msgEl = document.getElementById("receipt-preview-message");
    if (!businessEl || !metaEl || !msgEl) return;
    const business = document.getElementById("setting-business-name")?.value.trim() || state.settings.businessName || "SUBLI-INCA";
    const legalId = document.getElementById("setting-legal-id")?.value.trim() || "";
    const address = document.getElementById("setting-business-address")?.value.trim() || "";
    const delivery = document.getElementById("setting-delivery-estimate")?.value.trim() || "";
    const message = document.getElementById("setting-receipt-message")?.value.trim() || "Gracias por confiar en nuestro taller.";
    businessEl.textContent = business;

    const metaParts = [
        legalId ? `RUC/DNI: ${legalId}` : "",
        address,
        delivery ? `Entrega: ${delivery}` : ""
    ].filter(Boolean);
    metaEl.textContent = metaParts.join(" · ") || "Comprobante de pedido";

    if (advisorsEl) {
        const storedAdvisors = normalizeWhatsAppAdvisorsSetting(state.settings);
        const liveAdvisors = [
            {
                number: normalizeSettingsPhone(document.getElementById("setting-advisor-1-phone")?.value || storedAdvisors[0].number),
                activo: document.getElementById("setting-advisor-1-active") ? Boolean(document.getElementById("setting-advisor-1-active").checked) : storedAdvisors[0].activo
            },
            {
                number: normalizeSettingsPhone(document.getElementById("setting-advisor-2-phone")?.value || storedAdvisors[1].number),
                activo: document.getElementById("setting-advisor-2-active") ? Boolean(document.getElementById("setting-advisor-2-active").checked) : storedAdvisors[1].activo
            }
        ];
        const activeNumbers = [...new Set(liveAdvisors.filter(a => a.activo && a.number).map(a => a.number))];
        const fallbackNumbers = [...new Set(liveAdvisors.filter(a => a.number).map(a => a.number))];
        const shownNumbers = activeNumbers.length ? activeNumbers : fallbackNumbers;
        advisorsEl.textContent = shownNumbers.length ? `WhatsApp: ${shownNumbers.join(" / ")}` : "";
        advisorsEl.hidden = !shownNumbers.length;
    }
    msgEl.textContent = message;
}

function updateAdvisorsRoutingPreview() {
    const name1 = document.getElementById("setting-advisor-1-name")?.value.trim() || "Asesora 1";
    const raw1 = document.getElementById("setting-advisor-1-phone")?.value || "";
    const active1 = Boolean(document.getElementById("setting-advisor-1-active")?.checked);
    const name2 = document.getElementById("setting-advisor-2-name")?.value.trim() || "Asesor 2";
    const raw2 = document.getElementById("setting-advisor-2-phone")?.value || "";
    const active2 = Boolean(document.getElementById("setting-advisor-2-active")?.checked);

    const status = getWhatsAppRoutingStatus([
        { name: name1, number: raw1, activo: active1 },
        { name: name2, number: raw2, activo: active2 }
    ]);
    const badge = document.getElementById("whatsapp-routing-badge");
    if (badge) {
        badge.textContent = status.label;
        badge.className = `routing-status-badge is-${status.tone}`;
    }

    [
        { raw: raw1, hintId: "advisor-1-format-hint", btnId: "advisor-1-test-btn" },
        { raw: raw2, hintId: "advisor-2-format-hint", btnId: "advisor-2-test-btn" }
    ].forEach(({ raw, hintId, btnId }) => {
        const normalized = normalizeSettingsPhone(raw);
        const hint = document.getElementById(hintId);
        if (hint) {
            hint.textContent = normalized
                ? `✓ Formato válido (${normalized})`
                : "Ingresa 9 dígitos o formato 519XXXXXXXX";
            hint.className = `advisor-format-hint ${normalized ? "is-valid" : "is-invalid"}`;
        }
        const btn = document.getElementById(btnId);
        if (btn) {
            btn.href = normalized ? `https://wa.me/${normalized}` : "#";
            btn.classList.toggle("is-disabled", !normalized);
            btn.setAttribute("aria-disabled", String(!normalized));
        }
    });
    updateReceiptPreview();
}

function renderSettings() {
    if (typeof syncTopbarBrandProfile === "function") syncTopbarBrandProfile();
    const advisors = normalizeWhatsAppAdvisorsSetting(state.settings);
    const values = {
        "setting-business-name": state.settings.businessName,
        "setting-legal-id": state.settings.legalId,
        "setting-business-address": state.settings.businessAddress || "",
        "setting-delivery-estimate": state.settings.deliveryEstimate || "",
        "setting-advisor-1-name": advisors[0].name,
        "setting-advisor-1-phone": advisors[0].number,
        "setting-advisor-2-name": advisors[1].name,
        "setting-advisor-2-phone": advisors[1].number,
        "setting-receipt-message": state.settings.receiptMessage
    };
    Object.entries(values).forEach(([id, value]) => {
        const field = document.getElementById(id);
        if (field && document.activeElement !== field) field.value = value;
    });
    const active1 = document.getElementById("setting-advisor-1-active");
    const active2 = document.getElementById("setting-advisor-2-active");
    if (active1 && document.activeElement !== active1) active1.checked = advisors[0].activo;
    if (active2 && document.activeElement !== active2) active2.checked = advisors[1].activo;
    updateReceiptPreview();
    updateAdvisorsRoutingPreview();
}

function normalizeClientNameDisplay(name) {
    return String(name || "").trim().replace(/\s+/g, " ");
}

function normalizeClientNameKey(name) {
    return normalizeText(normalizeClientNameDisplay(name));
}

function normalizeClientPhoneKey(phone) {
    const digits = String(phone || "").replace(/\D/g, "");
    if (!digits) return "";
    if (digits.length === 11 && digits.startsWith("51")) return digits.slice(2);
    return digits.length > 9 && digits.startsWith("51") ? digits.slice(-9) : digits;
}

function formatWhatsAppPhoneDigits(phone) {
    const digits = String(phone || "").replace(/\D/g, "");
    if (!digits) return "";
    const normalized = normalizeClientPhoneKey(digits);
    if (normalized.length === 9) return `51${normalized}`;
    if (digits.startsWith("51") && digits.length === 11) return digits;
    return digits;
}

function getConsolidatedClients(orders = state.orders) {
    const byPhone = new Map();
    const byName = new Map();
    const list = [];
    const sourceOrders = Array.isArray(orders) ? orders : [];

    // Procesar primero los pedidos con teléfono para que sirvan de ancla al fusionar pedidos sin teléfono del mismo nombre
    const orderedForMerge = [...sourceOrders].sort((a, b) => {
        const aHasPhone = normalizeClientPhoneKey(a?.phone) ? 0 : 1;
        const bHasPhone = normalizeClientPhoneKey(b?.phone) ? 0 : 1;
        return aHasPhone - bHasPhone;
    });

    orderedForMerge.forEach(order => {
        if (!order || typeof order !== "object") return;
        const cleanName = normalizeClientNameDisplay(order.customer);
        const phoneKey = normalizeClientPhoneKey(order.phone);
        const nameKey = normalizeClientNameKey(cleanName);
        if (!phoneKey && !nameKey) return;

        let client = null;
        if (phoneKey && byPhone.has(phoneKey)) {
            client = byPhone.get(phoneKey);
        } else if (phoneKey && nameKey && byName.has(nameKey) && !normalizeClientPhoneKey(byName.get(nameKey).phone)) {
            client = byName.get(nameKey);
            client.phone = phoneKey;
            client.key = phoneKey;
            byPhone.set(phoneKey, client);
        } else if (!phoneKey && nameKey && byName.has(nameKey)) {
            client = byName.get(nameKey);
        }

        if (!client) {
            client = {
                key: phoneKey || nameKey,
                name: cleanName || "Cliente sin nombre",
                phone: phoneKey || String(order.phone || "").trim(),
                orders: 0,
                total: 0,
                paid: 0,
                receivable: 0,
                history: [],
                orderIds: [],
                latest: order.createdAt
            };
            list.push(client);
            if (phoneKey) byPhone.set(phoneKey, client);
            if (nameKey && !byName.has(nameKey)) byName.set(nameKey, client);
        } else {
            if (phoneKey && !normalizeClientPhoneKey(client.phone)) {
                client.phone = phoneKey;
                client.key = phoneKey;
                byPhone.set(phoneKey, client);
            }
            if (nameKey && !byName.has(nameKey)) byName.set(nameKey, client);
        }

        const cancelled = isCancelled(order);
        client.orderIds.push(order.id);
        if (!cancelled) {
            client.orders += 1;
            client.total = Number((client.total + Math.max(0, Number(order.total) || 0)).toFixed(2));
            client.paid = Number((client.paid + getRecognizedRevenue(order)).toFixed(2));
            client.receivable = Number((client.receivable + getReceivable(order)).toFixed(2));
        }
        client.history.push({
            code: order.code,
            createdAt: order.createdAt,
            total: order.total,
            paid: cancelled ? 0 : getRecognizedRevenue(order),
            receivable: cancelled ? 0 : getReceivable(order),
            status: order.status,
            cancelled,
            items: (Array.isArray(order.items) ? order.items : []).map(item => `${item.productName} × ${item.quantity}`).join(", ")
        });
        if (new Date(order.createdAt) >= new Date(client.latest)) {
            client.latest = order.createdAt;
            if (cleanName && normalizeClientNameKey(cleanName) !== "cliente sin nombre") {
                client.name = cleanName;
            }
            if (phoneKey) client.phone = phoneKey;
        }
    });

    return list
        .map(client => ({
            ...client,
            history: [...client.history].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        }))
        .sort((a, b) => new Date(b.latest) - new Date(a.latest));
}

function getSearchedClients(allClients = getConsolidatedClients()) {
    const localSearchInput = document.getElementById("clients-search");
    const localQuery = normalizeText(localSearchInput ? localSearchInput.value : "");
    return allClients.filter(client => {
        const searchable = [client.name, client.phone, ...client.history.flatMap(entry => [entry.code, entry.items])];
        if (!matchesSearch(searchable)) return false;
        if (localQuery && !normalizeText(`${client.name} ${client.phone} ${client.history.map(e => e.code).join(" ")}`).includes(localQuery)) {
            return false;
        }
        return true;
    });
}

function getFilteredClients(allClients = getConsolidatedClients()) {
    return getSearchedClients(allClients).filter(client => {
        if (state.clientFilter === "debt") return client.receivable > 0;
        if (state.clientFilter === "frequent") return client.orders >= 2;
        return true;
    });
}

function buildClientWhatsAppUrl(client, { includeText = true } = {}) {
    const waDigits = formatWhatsAppPhoneDigits(client?.phone);
    if (!waDigits) return "";
    if (!includeText) return `https://wa.me/${waDigits}`;
    const latestCode = client.history?.[0]?.code;
    const business = state.settings?.businessName || "SUBLI-INCA";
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

async function exportClientsExcel() {
    if (!window.ExcelJS) {
        exportClientsCSV();
        showAdminToast("Sin conexión a ExcelJS; se descargó respaldo en CSV.", "warning");
        return;
    }

    try {
        const clients = [...getFilteredClients()].sort((a, b) => {
            const recDiff = Number(b.receivable || 0) - Number(a.receivable || 0);
            if (Math.abs(recDiff) > 0.001) return recDiff;
            const totalDiff = Number(b.total || 0) - Number(a.total || 0);
            if (Math.abs(totalDiff) > 0.001) return totalDiff;
            return Number(b.orders || 0) - Number(a.orders || 0);
        });

        const logoAsset = await loadExcelBrandLogo();
        const workbook = new window.ExcelJS.Workbook();
        workbook.creator = "SUBLI-INCA";
        workbook.created = new Date();
        workbook.calcProperties = { fullCalcOnLoad: true };
        const sheet = workbook.addWorksheet("Cartera Clientes", {
            views: [{ state: "frozen", ySplit: 8, showGridLines: false }]
        });

        applyExcelExecutiveHeader(
            workbook,
            sheet,
            "J",
            "SUBLI-INCA · Cartera de Clientes y Cobranza",
            `Exportado: ${getExportTimestampLabel()}  ·  Usuario: ${getActiveExportUserLabel()}  ·  Clientes listados: ${clients.length}`,
            logoAsset
        );

        sheet.getRow(4).height = 10;
        sheet.getRow(5).height = 19;
        sheet.getRow(6).height = 28;
        sheet.getRow(7).height = 10;

        const dataStartRow = 9;
        const dataEndRow = clients.length ? dataStartRow + clients.length - 1 : dataStartRow;

        const getClientSegment = client => {
            if (client.orders >= 3 || client.total >= 200) return "VIP";
            if (client.orders === 2) return "Recurrente";
            return "Nuevo";
        };

        const vipCount = clients.filter(c => getClientSegment(c) === "VIP").length;
        const totalSold = Number(clients.reduce((sum, c) => sum + Number(c.total || 0), 0).toFixed(2));
        const totalPending = Number(clients.reduce((sum, c) => sum + Number(c.receivable || 0), 0).toFixed(2));
        const totalOrdersCount = clients.reduce((sum, c) => sum + Number(c.orders || 0), 0);
        const totalPaid = Number(Math.max(0, totalSold - totalPending).toFixed(2));

        applyExcelSummaryCard(sheet, "A", "B", 5, 6, "TOTAL CLIENTES",
            clients.length ? { formula: `COUNTA(A${dataStartRow}:A${dataEndRow})`, result: clients.length } : 0,
            { valueColorArgb: "FF1E293B" });
        applyExcelSummaryCard(sheet, "C", "D", 5, 6, "CLIENTES VIP",
            clients.length ? { formula: `COUNTIF(C${dataStartRow}:C${dataEndRow},"VIP")`, result: vipCount } : 0,
            { valueColorArgb: "FFB45309" });
        applyExcelSummaryCard(sheet, "E", "G", 5, 6, "CARTERA TOTAL VENDIDA",
            clients.length ? { formula: `SUM(E${dataStartRow}:E${dataEndRow})`, result: totalSold } : 0,
            { numFmt: EXCEL_CURRENCY_FORMAT, valueColorArgb: "FF15803D" });
        applyExcelSummaryCard(sheet, "H", "J", 5, 6, "SALDO TOTAL POR COBRAR",
            clients.length ? { formula: `SUM(G${dataStartRow}:G${dataEndRow})`, result: totalPending } : 0,
            { numFmt: EXCEL_CURRENCY_FORMAT, valueColorArgb: "FFB91C1C" });

        const headers = [
            "Cliente",
            "Teléfono / WhatsApp",
            "Segmento",
            "Pedidos",
            "Total Comprado (S/)",
            "Pagado (S/)",
            "Saldo Pendiente (S/)",
            "Ticket Promedio (S/)",
            "Última Compra",
            "Historial Reciente"
        ];

        const headerRow = sheet.getRow(8);
        headerRow.height = 30;
        headers.forEach((text, index) => {
            const cell = headerRow.getCell(index + 1);
            cell.value = text;
            cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF334155" } };
            cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
            cell.alignment = {
                vertical: "middle",
                horizontal: (index >= 4 && index <= 7) ? "right" : (index === 2 || index === 3 || index === 8 ? "center" : "left")
            };
            cell.border = EXCEL_HEADER_BORDER;
        });

        sheet.autoFilter = { from: "A8", to: "J8" };

        const measuredRows = [];
        clients.forEach((client, idx) => {
            const rowNum = dataStartRow + idx;
            const row = sheet.getRow(rowNum);
            const segment = getClientSegment(client);
            const totalVal = Number(client.total || 0);
            const receivableVal = Number(client.receivable || 0);
            const paidVal = Math.max(0, totalVal - receivableVal);
            const avgTicket = client.orders > 0 ? totalVal / client.orders : 0;
            const lastDateStr = getOrderDateKey(client.latest);
            const historyText = formatCompactClientHistory(client.history);

            measuredRows.push([
                client.name || "",
                client.phone || "",
                segment,
                String(client.orders || 0),
                `S/ ${totalVal.toFixed(2)}`,
                `S/ ${paidVal.toFixed(2)}`,
                `S/ ${receivableVal.toFixed(2)}`,
                `S/ ${avgTicket.toFixed(2)}`,
                lastDateStr,
                historyText
            ]);

            row.values = [
                client.name || "",
                client.phone || "",
                segment,
                Number(client.orders || 0),
                Number(totalVal.toFixed(2)),
                { formula: `MAX(0,E${rowNum}-G${rowNum})`, result: Number(paidVal.toFixed(2)) },
                Number(receivableVal.toFixed(2)),
                { formula: `IF(D${rowNum}>0,E${rowNum}/D${rowNum},0)`, result: Number(avgTicket.toFixed(2)) },
                lastDateStr,
                historyText
            ];

            const zebraFill = idx % 2 === 1 ? "FFF8FAFC" : "FFFFFFFF";
            for (let col = 1; col <= 10; col++) {
                const cell = row.getCell(col);
                cell.font = { name: "Calibri", size: 10, color: { argb: "FF1E293B" } };
                cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: zebraFill } };
                cell.border = EXCEL_THIN_BORDER;
                cell.alignment = {
                    vertical: "middle",
                    horizontal: (col >= 5 && col <= 8) ? "right" : (col === 3 || col === 4 || col === 9 ? "center" : "left")
                };
            }

            row.getCell(1).font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF0F172A" } };

            const segCell = row.getCell(3);
            if (segment === "VIP") {
                segCell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFB45309" } };
            } else if (segment === "Recurrente") {
                segCell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF334155" } };
            } else {
                segCell.font = { name: "Calibri", size: 10, color: { argb: "FF64748B" } };
            }

            row.getCell(5).numFmt = EXCEL_CURRENCY_FORMAT;
            row.getCell(6).numFmt = EXCEL_CURRENCY_FORMAT;
            row.getCell(7).numFmt = EXCEL_CURRENCY_FORMAT;
            row.getCell(8).numFmt = EXCEL_CURRENCY_FORMAT;

            if (receivableVal > 0) {
                row.getCell(7).font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFB91C1C" } };
            }

            row.getCell(10).alignment = { vertical: "middle", horizontal: "left", wrapText: true };
            row.height = 28;
        });

        const totalRowNum = clients.length ? dataEndRow + 1 : dataStartRow;
        const totalRow = sheet.getRow(totalRowNum);
        totalRow.height = 28;
        totalRow.getCell(1).value = "TOTALES";
        totalRow.getCell(4).value = clients.length
            ? { formula: `SUM(D${dataStartRow}:D${dataEndRow})`, result: totalOrdersCount }
            : 0;
        totalRow.getCell(5).value = clients.length
            ? { formula: `SUM(E${dataStartRow}:E${dataEndRow})`, result: totalSold }
            : 0;
        totalRow.getCell(6).value = clients.length
            ? { formula: `SUM(F${dataStartRow}:F${dataEndRow})`, result: totalPaid }
            : 0;
        totalRow.getCell(7).value = clients.length
            ? { formula: `SUM(G${dataStartRow}:G${dataEndRow})`, result: totalPending }
            : 0;
        totalRow.getCell(8).value = {
            formula: `IF(D${totalRowNum}>0,E${totalRowNum}/D${totalRowNum},0)`,
            result: totalOrdersCount > 0 ? Number((totalSold / totalOrdersCount).toFixed(2)) : 0
        };

        for (let col = 1; col <= 10; col++) {
            const cell = totalRow.getCell(col);
            cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
            cell.font = { name: "Calibri", size: 10.5, bold: true, color: { argb: "FF0F172A" } };
            cell.border = EXCEL_TOTAL_BORDER;
            cell.alignment = {
                vertical: "middle",
                horizontal: (col >= 5 && col <= 8) ? "right" : (col === 4 ? "center" : "left")
            };
        }
        totalRow.getCell(5).numFmt = EXCEL_CURRENCY_FORMAT;
        totalRow.getCell(6).numFmt = EXCEL_CURRENCY_FORMAT;
        totalRow.getCell(7).numFmt = EXCEL_CURRENCY_FORMAT;
        totalRow.getCell(8).numFmt = EXCEL_CURRENCY_FORMAT;

        applyExcelOuterTableBorder(sheet, 8, totalRowNum, 1, 10, "FF475569");

        applyAutoColumnWidths(sheet, headers, measuredRows, {
            minWidths: { 0: logoAsset ? 25 : 22, 1: 27, 2: 16, 3: 15, 4: 27, 5: 19, 6: 28, 7: 28, 8: 21, 9: 42 },
            maxWidths: { 0: 30, 9: 42 }
        });

        await downloadExcelWorkbook(workbook, `subli-inca-clientes-${getOrderDateKey(new Date())}.xlsx`);
        showAdminToast("Cartera de clientes (.xlsx) descargada correctamente.");
    } catch (error) {
        console.error("Error al generar Excel de clientes (.xlsx):", error);
        exportClientsCSV();
        showAdminToast("No se pudo generar .xlsx; se descargó respaldo en CSV.", "warning");
    }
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

    const searchedClients = getSearchedClients(allClients);
    const clientPillCounts = {
        all: searchedClients.length,
        debt: searchedClients.filter(client => client.receivable > 0).length,
        frequent: searchedClients.filter(client => client.orders >= 2).length
    };
    document.querySelectorAll("[data-client-filter]").forEach(button => {
        const key = button.dataset.clientFilter || "all";
        const active = key === state.clientFilter;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-pressed", String(active));
        const countEl = button.querySelector("[data-client-filter-count]");
        if (countEl && Object.prototype.hasOwnProperty.call(clientPillCounts, key)) {
            countEl.textContent = String(clientPillCounts[key]);
        }
    });

    const ordered = getFilteredClients(allClients);
    if (resultCountEl) {
        resultCountEl.textContent = `${ordered.length} ${ordered.length === 1 ? "cliente" : "clientes"}`;
    }

    clientsList.replaceChildren();
    if (!ordered.length) {
        const hasOrders = state.orders.length > 0;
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
        card.className = `client-card${client.receivable > 0 ? " has-debt" : ""}`;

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

        const editClientBtn = document.createElement("button");
        editClientBtn.type = "button";
        editClientBtn.className = "client-edit-icon-btn";
        editClientBtn.dataset.action = "edit-client";
        editClientBtn.dataset.clientKey = client.key || "";
        editClientBtn.dataset.customer = client.name || "";
        editClientBtn.dataset.phone = client.phone || "";
        editClientBtn.title = "Editar cliente";
        editClientBtn.setAttribute("aria-label", `Editar datos de ${client.name}`);
        editClientBtn.innerHTML = '<i class="fa-regular fa-pen-to-square" aria-hidden="true"></i><span>Editar</span>';

        header.append(avatar, copy, editClientBtn);

        const badges = document.createElement("div");
        badges.className = "client-badges";

        const ordersBadge = document.createElement("span");
        ordersBadge.className = "client-badge";
        ordersBadge.textContent = `${client.orders} ${client.orders === 1 ? "pedido" : "pedidos"}`;

        const totalBadge = document.createElement("span");
        totalBadge.className = "client-badge is-revenue";
        totalBadge.textContent = `Comprado: ${formatCurrency(client.total)}`;

        const debtBadge = document.createElement("span");
        debtBadge.className = `client-badge ${client.receivable > 0 ? "is-debt" : "is-clear"}`;
        debtBadge.textContent = client.receivable > 0
            ? `Por cobrar: ${formatCurrency(client.receivable)}`
            : `Al día · ${formatCurrency(0)}`;

        badges.append(ordersBadge, totalBadge, debtBadge);

        const purchases = document.createElement("div");
        purchases.className = "client-purchases";
        const purchasesTitle = document.createElement("p");
        purchasesTitle.className = "client-purchases-title";
        purchasesTitle.textContent = "Última compra";

        const VISIBLE_PURCHASES = 1;
        const visibleHistory = client.history.slice(0, VISIBLE_PURCHASES);
        const extraHistory = client.history.slice(VISIBLE_PURCHASES);

        const buildPurchaseItem = entry => {
            const li = document.createElement("li");
            li.className = `client-purchase-item${entry.cancelled ? " is-cancelled" : ""}`;
            const topRow = document.createElement("div");
            topRow.className = "client-purchase-top";
            const itemsText = document.createElement("span");
            itemsText.className = "client-purchase-desc";
            const descText = `#${entry.code} · ${entry.items || "Pedido personalizado"}`;
            itemsText.textContent = descText;
            itemsText.title = descText;
            topRow.appendChild(itemsText);
            if (entry.cancelled) {
                const cancelledTag = document.createElement("span");
                cancelledTag.className = "client-purchase-cancelled-badge";
                cancelledTag.textContent = "Cancelado";
                topRow.appendChild(cancelledTag);
            }
            const entryMeta = document.createElement("span");
            entryMeta.className = "client-purchase-meta";
            entryMeta.textContent = entry.cancelled
                ? `Excluido · ${formatDate(entry.createdAt)}`
                : `${formatCurrency(entry.total)} · ${formatDate(entry.createdAt)}`;
            li.append(topRow, entryMeta);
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
    const fragment = document.createDocumentFragment();
    orders.forEach(order => fragment.appendChild(createOrderRow(order)));
    container.appendChild(fragment);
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
    thumb.className = compact ? "order-card-ref-thumb" : "order-modal-item-thumb";
    thumb.width = compact ? 54 : 48;
    thumb.height = compact ? 54 : 48;
    if (!compact) {
        thumb.style.cssText = "width:48px;height:48px;min-width:48px;min-height:48px;max-width:48px;max-height:48px;object-fit:cover;border-radius:8px;border:1px solid rgba(255,255,255,0.16);cursor:pointer;display:block;";
    }
    setImage(thumb, refImg, `Diseño ${item.productName || "adjunto"}`);
    thumb.addEventListener("click", () => openReferenceImagePreview(order, item, refImg));

    const actions = document.createElement("div");
    actions.className = compact ? "order-card-ref-actions" : "order-modal-item-actions";

    const viewBtn = document.createElement("button");
    viewBtn.type = "button";
    viewBtn.className = compact ? "order-ref-btn order-ref-btn-view" : "table-action";
    viewBtn.innerHTML = compact
        ? '<i class="fa-regular fa-eye" aria-hidden="true"></i><span>Ver diseño</span>'
        : "Ver diseño";
    viewBtn.addEventListener("click", () => openReferenceImagePreview(order, item, refImg));

    const filename = getReferenceDownloadName(order, item, refImg);
    const dlBtn = document.createElement("button");
    dlBtn.type = "button";
    dlBtn.className = compact ? "order-ref-btn order-ref-btn-dl" : "table-action";
    dlBtn.innerHTML = compact
        ? '<i class="fa-solid fa-download" aria-hidden="true"></i><span>Descargar</span>'
        : "Descargar";
    dlBtn.addEventListener("click", () => downloadReferenceImage(refImg, filename));

    actions.append(viewBtn, dlBtn);
    refBox.className = compact ? "order-card-ref-box" : "order-modal-item-ref";
    refBox.append(thumb, actions);
    return refBox;
}

function appendOrderItemDetails(details, order, item) {
    const itemWrap = document.createElement("div");
    itemWrap.className = "order-item-entry";

    const info = document.createElement("div");
    info.className = "order-item-info";

    const productLine = document.createElement("span");
    productLine.className = "order-item-title";
    productLine.textContent = `${item.quantity}x ${item.productName}`;

    const variantLine = document.createElement("small");
    variantLine.className = "order-item-variant";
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
    extraContainer.className = "order-items-extra";
    extraContainer.hidden = true;
    extraItems.forEach(item => appendOrderItemDetails(extraContainer, order, item));

    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "order-items-toggle-btn";
    toggleBtn.innerHTML = `<i class="fa-solid fa-chevron-down" aria-hidden="true"></i><span>Ver todos los productos (${order.items.length})</span>`;

    let expanded = false;
    toggleBtn.addEventListener("click", () => {
        expanded = !expanded;
        extraContainer.hidden = !expanded;
        toggleBtn.classList.toggle("is-expanded", expanded);
        toggleBtn.innerHTML = expanded
            ? '<i class="fa-solid fa-chevron-up" aria-hidden="true"></i><span>Ocultar productos adicionales</span>'
            : `<i class="fa-solid fa-chevron-down" aria-hidden="true"></i><span>Ver todos los productos (${order.items.length})</span>`;
    });

    details.append(extraContainer, toggleBtn);
}

function createOrderRow(order) {
    const statusToneClass = getOrderStatusToneClass(order.status);
    const row = document.createElement("article");
    row.className = `order-row order-card-3zone ${statusToneClass}`;
    row.dataset.searchText = normalizeText(orderSearchValues(order).join(" "));

    // ZONA 1: Identificación del pedido y cliente
    const identityZone = document.createElement("div");
    identityZone.className = "order-zone-identity order-main";

    const image = document.createElement("img");
    image.className = "order-image";
    const firstItem = order.items[0];
    const product = state.products.find(item => String(item.id) === String(firstItem?.productId));
    // Imagen principal: siempre foto del producto del catálogo (item.image), nunca referenceImage
    setImage(image, firstItem?.image || product?.imagen, firstItem?.productName || "Pedido SUBLI-INCA");

    const identityCopy = document.createElement("div");
    identityCopy.className = "order-identity-copy";

    const code = document.createElement("span");
    code.className = "order-code order-code-badge";
    code.textContent = `#${order.code}`;

    const customer = document.createElement("span");
    customer.className = "subli-client-label";
    customer.setAttribute(
        "style",
        "display:block !important; color:#FFFFFF !important; font-size:15px !important; font-weight:700 !important; line-height:1.3 !important; opacity:1 !important; visibility:visible !important;"
    );
    const customerNameText = String(
        order.customer ||
        order.clienteNombre ||
        order.nombreCliente ||
        order.cliente?.nombre ||
        (typeof order.cliente === "string" ? order.cliente : "") ||
        ""
    ).trim() || "Sin nombre";
    customer.textContent = customerNameText;
    customer.title = customerNameText;

    const cleanPhone = String(order.phone || "").trim();
    const digitsPhone = cleanPhone.replace(/\D/g, "");
    let phoneEl;
    if (cleanPhone && digitsPhone.length >= 6) {
        phoneEl = document.createElement("a");
        phoneEl.className = "order-phone-link";
        const waNumber = digitsPhone.length === 9 ? `51${digitsPhone}` : digitsPhone;
        phoneEl.href = `https://wa.me/${waNumber}`;
        phoneEl.target = "_blank";
        phoneEl.rel = "noopener noreferrer";
        const waIcon = document.createElement("i");
        waIcon.className = "fa-brands fa-whatsapp";
        waIcon.setAttribute("aria-hidden", "true");
        const phoneText = document.createElement("span");
        phoneText.textContent = cleanPhone;
        phoneEl.append(waIcon, phoneText);
    } else {
        phoneEl = document.createElement("span");
        phoneEl.className = "order-phone-muted";
        phoneEl.textContent = cleanPhone || "Sin teléfono";
    }

    const date = document.createElement("small");
    date.className = "order-date-meta";
    const clockIcon = document.createElement("i");
    clockIcon.className = "fa-regular fa-clock";
    clockIcon.setAttribute("aria-hidden", "true");
    const dateText = document.createElement("span");
    dateText.textContent = formatDate(order.createdAt);
    date.append(clockIcon, dateText);

    identityCopy.append(code, customer, phoneEl, date);
    identityZone.append(image, identityCopy);

    // ZONA 2: Productos y archivo de diseño para taller
    const details = document.createElement("div");
    details.className = "order-details order-zone-workshop";
    const MAX_VISIBLE_ITEMS = 2;
    const visibleItems = order.items.slice(0, MAX_VISIBLE_ITEMS);
    visibleItems.forEach(item => appendOrderItemDetails(details, order, item));
    if (!order.items.length) {
        const productLine = document.createElement("span");
        productLine.className = "order-item-empty";
        productLine.textContent = "Detalle de producto no disponible";
        details.appendChild(productLine);
    } else if (order.items.length > MAX_VISIBLE_ITEMS) {
        appendOrderItemsToggle(details, order, MAX_VISIBLE_ITEMS);
    }

    // ZONA 3: Finanzas, Estado y Acciones
    const actionsZone = document.createElement("div");
    actionsZone.className = "order-total order-zone-actions";

    const financeBox = document.createElement("div");
    financeBox.className = "order-finance-stack";
    const amount = document.createElement("strong");
    amount.className = "order-total-value";
    amount.textContent = formatCurrency(order.total);
    financeBox.appendChild(amount);

    const receivable = getReceivable(order);
    if (!isCancelled(order) && receivable > 0) {
        const balanceEl = document.createElement("span");
        balanceEl.className = "order-balance-pending";
        balanceEl.textContent = `Saldo: ${formatCurrency(receivable)}`;
        financeBox.appendChild(balanceEl);
    }

    const statusWrap = document.createElement("div");
    statusWrap.className = `order-status-pill-wrap ${getOrderStatusToneClass(order.status)}`;
    const statusDot = document.createElement("span");
    statusDot.className = "order-status-dot";
    statusDot.setAttribute("aria-hidden", "true");
    const status = document.createElement("select");
    status.className = "order-status-select";
    status.setAttribute("aria-label", `Estado de ${order.code}`);
    status.dataset.orderStatus = order.id;
    ORDER_STATUSES.forEach(value => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = value;
        option.selected = value === order.status;
        status.appendChild(option);
    });
    statusWrap.append(statusDot, status);

    const buttonsRow = document.createElement("div");
    buttonsRow.className = "order-action-buttons";
    const isOrderCancelled = isCancelled(order);
    if (!isOrderCancelled && receivable > 0) {
        const payment = document.createElement("button");
        payment.type = "button";
        payment.className = "order-action-btn order-action-pay";
        payment.dataset.action = "add-payment";
        payment.dataset.id = order.id;
        payment.innerHTML = '<i class="fa-solid fa-coins" aria-hidden="true"></i><span>Abonar</span>';
        buttonsRow.appendChild(payment);
    } else if (!isOrderCancelled && receivable <= 0) {
        const paidBadge = document.createElement("span");
        paidBadge.className = "order-paid-badge";
        paidBadge.textContent = "✓ Pagado";
        buttonsRow.appendChild(paidBadge);
    }
    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "order-action-btn order-action-edit";
    edit.dataset.action = "edit-order";
    edit.dataset.id = order.id;
    edit.innerHTML = '<i class="fa-regular fa-pen-to-square" aria-hidden="true"></i><span>Editar</span>';
    buttonsRow.appendChild(edit);

    actionsZone.append(financeBox, statusWrap, buttonsRow);

    row.append(identityZone, details, actionsZone);
    return row;
}


function createRecentOrder(order) {
    const row = document.createElement("article");
    row.className = "recent-order";
    row.tabIndex = 0;
    row.setAttribute("role", "button");
    row.setAttribute("aria-label", `Ver pedido #${order.code} en Pedidos`);
    const openInOrders = () => {
        state.orderStatus = "all";
        setActiveView("orders");
    };
    row.addEventListener("click", openInOrders);
    row.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openInOrders();
        }
    });
    const image = document.createElement("img");
    image.className = "recent-order-image";
    const firstItem = order.items[0];
    const product = state.products.find(item => String(item.id) === String(firstItem?.productId));
    setImage(image, firstItem?.image || product?.imagen, firstItem?.productName || "Pedido SUBLI-INCA");

    const copy = document.createElement("div");
    copy.className = "recent-order-copy";
    const code = document.createElement("strong");
    const rawCode = String(order.code || "").trim().replace(/^#+/, "");
    const displayCode = rawCode || (order.kind === "sale" ? `VTA-${String(order.id).slice(-4)}` : `PED-${String(order.id).slice(-4)}`);
    code.textContent = `#${displayCode}`;
    code.title = `#${displayCode}`;
    const customer = document.createElement("span");
    customer.textContent = `${order.customer} · ${firstItem?.productName || "Pedido personalizado"}`;
    const date = document.createElement("small");
    date.textContent = formatDate(order.createdAt);
    copy.append(code, customer, date);

    const side = document.createElement("div");
    side.className = "recent-order-side";
    const total = document.createElement("strong");
    total.className = "recent-order-total";
    total.textContent = formatCurrency(order.total);
    const badge = document.createElement("span");
    badge.className = `status-badge ${statusClass(order.status)}`;
    badge.textContent = order.status;
    side.append(total, badge);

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

function matchesProductStatus(product, status = state.productStatus) {
    if (status === "active") return product.activo === true;
    if (status === "inactive") return product.activo !== true;
    return true;
}

const ADMIN_PRODUCTS_PAGE_SIZE = 12;

function resolveActiveAdminProductCategory(statusFiltered = null) {
    const categories = getAllManagedCategoryNames();
    if (!categories.length) {
        state.productCategory = "";
        return "";
    }
    const pool = Array.isArray(statusFiltered)
        ? statusFiltered
        : state.products.filter(product => matchesProductStatus(product));
    if (!pool.length) {
        return state.productCategory || categories[0];
    }
    const countsByKey = new Map();
    pool.forEach(product => {
        const key = normalizeText(product?.categoria || "");
        if (key) countsByKey.set(key, (countsByKey.get(key) || 0) + 1);
    });
    const currentKey = normalizeText(state.productCategory);
    if (currentKey && currentKey !== "todos") {
        const existing = categories.find(name => normalizeText(name) === currentKey);
        if (existing) {
            state.productCategory = existing;
            return existing;
        }
    }
    const firstWithProducts = categories.find(name => (countsByKey.get(normalizeText(name)) || 0) > 0);
    state.productCategory = firstWithProducts || categories[0];
    state.productSubcategory = "all";
    return state.productCategory;
}

function renderProductCategoryPills(isGlobalSearch = false) {
    const container = document.getElementById("admin-category-pills");
    if (!container) return;
    container.replaceChildren();

    const categories = getAllManagedCategoryNames();
    const statusFiltered = state.products.filter(product => matchesProductStatus(product));
    const countsByKey = new Map();
    statusFiltered.forEach(product => {
        const key = normalizeText(product?.categoria || "");
        if (key) countsByKey.set(key, (countsByKey.get(key) || 0) + 1);
    });

    const activeCategory = resolveActiveAdminProductCategory(statusFiltered);
    const activeKey = normalizeText(activeCategory);

    categories.forEach(name => {
        const count = countsByKey.get(normalizeText(name)) || 0;
        const btn = document.createElement("button");
        btn.type = "button";
        const isActive = !isGlobalSearch && normalizeText(name) === activeKey;
        btn.className = `admin-category-pill${isActive ? " is-active" : ""}`;
        btn.dataset.productCategoryPill = name;
        btn.setAttribute("aria-pressed", String(isActive));
        btn.innerHTML = `${window.escapeHTML(name)} <span>(${count})</span>`;
        container.appendChild(btn);
    });
}

function renderProductSubcategoryPills(activeCategory, isGlobalSearch = false) {
    const container = document.getElementById("admin-subcategory-pills");
    if (!container) return;
    container.replaceChildren();

    if (isGlobalSearch || !activeCategory) {
        container.hidden = true;
        return;
    }

    const subcategories = getManagedSubcategoriesForCategory(activeCategory);
    if (!subcategories.length) {
        state.productSubcategory = "all";
        container.hidden = true;
        return;
    }

    const catKey = normalizeText(activeCategory);
    const catProducts = state.products.filter(product =>
        matchesProductStatus(product) && normalizeText(product?.categoria || "") === catKey
    );

    const activeSubKey = state.productSubcategory === "all" ? "all" : normalizeText(state.productSubcategory);
    if (activeSubKey !== "all" && !subcategories.some(sub => normalizeText(sub) === activeSubKey)) {
        state.productSubcategory = "all";
    }
    const finalSubKey = state.productSubcategory === "all" ? "all" : normalizeText(state.productSubcategory);

    const items = [
        { label: `Todos en ${activeCategory}`, value: "all", count: catProducts.length },
        ...subcategories.map(sub => ({
            label: sub,
            value: sub,
            count: catProducts.filter(p => normalizeText(p?.subcategoria || "") === normalizeText(sub)).length
        }))
    ];

    items.forEach(item => {
        const btn = document.createElement("button");
        btn.type = "button";
        const isActive = item.value === "all"
            ? finalSubKey === "all"
            : normalizeText(item.value) === finalSubKey;
        btn.className = `admin-subcategory-pill${isActive ? " is-active" : ""}`;
        btn.dataset.productSubcatPill = item.value;
        btn.setAttribute("aria-pressed", String(isActive));
        btn.innerHTML = `${window.escapeHTML(item.label)} <span>(${item.count})</span>`;
        container.appendChild(btn);
    });
    container.hidden = false;
}

function paginateProducts(products, currentPage = 1, pageSize = ADMIN_PRODUCTS_PAGE_SIZE) {
    const list = Array.isArray(products) ? products : [];
    const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
    const safePage = Math.min(Math.max(1, Math.floor(Number(currentPage) || 1)), totalPages);
    const startIdx = (safePage - 1) * pageSize;
    return {
        page: safePage,
        totalPages,
        items: list.slice(startIdx, startIdx + pageSize)
    };
}

function renderProductsPagination(totalItems, totalPages) {
    const nav = document.getElementById("admin-products-pagination");
    if (!nav) return;
    nav.replaceChildren();
    if (totalItems <= ADMIN_PRODUCTS_PAGE_SIZE || totalPages <= 1) {
        nav.hidden = true;
        return;
    }

    const prevBtn = document.createElement("button");
    prevBtn.type = "button";
    prevBtn.className = "admin-page-btn";
    prevBtn.disabled = state.productPage <= 1;
    prevBtn.innerHTML = '<i class="fa-solid fa-chevron-left" aria-hidden="true"></i> Anterior';
    prevBtn.addEventListener("click", () => {
        if (state.productPage <= 1) return;
        state.productPage -= 1;
        renderProducts();
        scrollAdminViewToTopIfNeeded();
    });

    const indicator = document.createElement("span");
    indicator.className = "admin-page-indicator";
    indicator.textContent = `Página ${state.productPage} de ${totalPages}`;

    const nextBtn = document.createElement("button");
    nextBtn.type = "button";
    nextBtn.className = "admin-page-btn";
    nextBtn.disabled = state.productPage >= totalPages;
    nextBtn.innerHTML = 'Siguiente <i class="fa-solid fa-chevron-right" aria-hidden="true"></i>';
    nextBtn.addEventListener("click", () => {
        if (state.productPage >= totalPages) return;
        state.productPage += 1;
        renderProducts();
        scrollAdminViewToTopIfNeeded();
    });

    nav.append(prevBtn, indicator, nextBtn);
    nav.hidden = false;
}

function sortAdminProducts(products, sortKey = state.productSort) {
    const list = [...products];
    if (sortKey === "price_asc") {
        return list.sort((a, b) => (Number(a.precio) || 0) - (Number(b.precio) || 0));
    }
    if (sortKey === "price_desc") {
        return list.sort((a, b) => (Number(b.precio) || 0) - (Number(a.precio) || 0));
    }
    if (sortKey === "offers") {
        return list.sort((a, b) => {
            const discA = calcularDescuentoPorcentaje(a.precio, a.precioAnterior);
            const discB = calcularDescuentoPorcentaje(b.precio, b.precioAnterior);
            if (discB !== discA) return discB - discA;
            return (Number(b.id) || 0) - (Number(a.id) || 0);
        });
    }
    return list.sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0));
}

function renderProducts() {
    if (!productContainer) return;
    productContainer.replaceChildren();
    const query = normalizeText(`${state.search} ${state.productSearch}`);
    const isGlobalSearch = Boolean(query);

    const searchNotice = document.getElementById("admin-products-search-notice");
    if (searchNotice) searchNotice.hidden = !isGlobalSearch;

    const statusFiltered = state.products.filter(product => matchesProductStatus(product));
    const activeCategory = resolveActiveAdminProductCategory(statusFiltered);
    renderProductCategoryPills(isGlobalSearch);
    renderProductSubcategoryPills(activeCategory, isGlobalSearch);

    const selectedCategoryKey = normalizeText(activeCategory);
    const selectedSubcatKey = state.productSubcategory === "all" ? "" : normalizeText(state.productSubcategory);

    const filtered = statusFiltered.filter(product => {
        if (isGlobalSearch) {
            return normalizeText(`${product.nombre || ""} ${product.categoria || ""} ${product.subcategoria || ""} ${product.descripcion || ""}`).includes(query);
        }
        if (selectedCategoryKey && normalizeText(product.categoria || "") !== selectedCategoryKey) return false;
        if (selectedSubcatKey && normalizeText(product.subcategoria || "") !== selectedSubcatKey) return false;
        return true;
    });
    const products = sortAdminProducts(filtered, state.productSort);
    const resultCountEl = document.getElementById("products-result-count");
    if (resultCountEl) {
        resultCountEl.textContent = `${products.length} ${products.length === 1 ? "producto" : "productos"}`;
    }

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
        renderProductsPagination(0, 1);
        updateProductSummary();
        return;
    }
    if (!products.length) {
        productContainer.appendChild(createEmptyState(
            "Sin coincidencias",
            isGlobalSearch
                ? "No encontramos productos en el catálogo con esa búsqueda."
                : "No hay productos en esta categoría o subcategoría con el estado seleccionado.",
            false
        ));
        renderProductsPagination(0, 1);
        updateProductSummary();
        return;
    }

    const pagination = paginateProducts(products, state.productPage, ADMIN_PRODUCTS_PAGE_SIZE);
    state.productPage = pagination.page;
    const pageProducts = pagination.items;

    pageProducts.forEach(product => productContainer.appendChild(createProductCard(product)));
    renderProductsPagination(products.length, pagination.totalPages);
    updateProductSummary();
}

function updateProductSummary() {
    const active = state.products.filter(product => product.activo === true).length;
    document.getElementById("total-productos").textContent = String(state.products.length);
    document.getElementById("total-activos").textContent = String(active);
    document.getElementById("total-inactivos").textContent = String(state.products.length - active);
    document.querySelectorAll("#product-summary-filters .summary-filter-card").forEach(card => {
        const selected = card.dataset.productStatus === state.productStatus;
        card.classList.toggle("is-active", selected);
        card.setAttribute("aria-pressed", String(selected));
    });
}

function calcularDescuentoPorcentaje(precio, precioAnterior) {
    const actual = Number(precio);
    const anterior = Number(precioAnterior);
    if (!Number.isFinite(actual) || !Number.isFinite(anterior) || anterior <= 0 || anterior <= actual || actual < 0) {
        return 0;
    }
    return Math.round(((anterior - actual) / anterior) * 100);
}

function actualizarPreviewDescuentoAdmin() {
    const preview = document.getElementById("product-discount-preview");
    const priceInput = document.getElementById("product-price");
    const prevInput = document.getElementById("product-previous-price");
    if (!preview || !priceInput || !prevInput) return;
    const descuento = calcularDescuentoPorcentaje(priceInput.value, prevInput.value);
    if (descuento > 0) {
        preview.textContent = `Etiqueta: -${descuento}% OFF`;
        preview.hidden = false;
    } else {
        preview.textContent = "";
        preview.hidden = true;
    }
}

function createProductCard(product) {
    const card = document.createElement("article");
    card.className = "product-card";
    card.dataset.id = String(product.id);

    const media = document.createElement("div");
    media.className = "product-card-media";
    const image = document.createElement("img");
    image.className = "product-card-image";
    setImage(image, product.imagen, product.nombre || "Producto SUBLI-INCA");
    media.appendChild(image);

    const descuento = calcularDescuentoPorcentaje(product.precio, product.precioAnterior);
    if (descuento > 0) {
        const discountBadge = document.createElement("span");
        discountBadge.className = "product-discount-badge";
        discountBadge.textContent = `🔥 -${descuento}% OFF`;
        media.appendChild(discountBadge);
    }

    const active = product.activo === true;
    const mediaStatusBadge = document.createElement("span");
    mediaStatusBadge.className = `product-media-status ${active ? "is-active" : "is-inactive"}`;
    mediaStatusBadge.textContent = active ? "Activo" : "Inactivo";
    media.appendChild(mediaStatusBadge);

    const extraPhotos = parseProductJsonList(product.imagenesAdicionales || product.galeriaJson);
    if (extraPhotos.length > 0) {
        const photoBadge = document.createElement("span");
        photoBadge.className = "product-photo-count";
        photoBadge.textContent = `📷 ${extraPhotos.length + 1} fotos`;
        media.appendChild(photoBadge);
    }

    const body = document.createElement("div");
    body.className = "product-card-body";
    const top = document.createElement("div");
    top.className = "product-card-top";
    const category = document.createElement("span");
    category.className = "product-category-pill";
    const categoriaTexto = String(product.categoria || "Sin categoría").trim();
    const subcategoriaTexto = String(product.subcategoria || "").trim();
    category.textContent = subcategoriaTexto ? `${categoriaTexto} • ${subcategoriaTexto}` : categoriaTexto;
    const title = document.createElement("h3");
    title.textContent = product.nombre || "Producto sin nombre";
    top.append(category, title);

    const description = document.createElement("p");
    description.className = "product-card-description";
    description.textContent = product.descripcion || "Sin descripción.";
    const bottom = document.createElement("div");
    bottom.className = "product-card-bottom";
    const priceGroup = document.createElement("div");
    priceGroup.className = "product-price-group";
    const price = document.createElement("strong");
    price.className = "product-price";
    price.textContent = formatCurrency(product.precio);
    priceGroup.appendChild(price);
    if (descuento > 0) {
        const oldPrice = document.createElement("span");
        oldPrice.className = "product-price-old";
        oldPrice.textContent = formatCurrency(product.precioAnterior);
        priceGroup.appendChild(oldPrice);
    }
    bottom.append(priceGroup);

    const featured = isProductFeatured(product);
    const actions = document.createElement("div");
    actions.className = "product-card-actions";
    actions.append(
        createProductAction("Editar", "edit-product", product.id),
        createProductAction(active ? "Desactivar" : "Activar", "toggle-product", product.id),
        createProductAction(featured ? "★ Destacado" : "☆ Destacar", "toggle-featured", product.id, `toggle-featured${featured ? " is-featured" : ""}`),
        createProductAction("Eliminar", "delete-product", product.id, "delete-product")
    );
    body.append(top, description, bottom, actions);
    card.append(media, body);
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
    resolveActiveAdminProductCategory();
    renderProductCategoryPills(Boolean(normalizeText(`${state.search} ${state.productSearch}`)));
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
    else if (category === "llaveros") baseId = "llavero";
    else if (category === "pijamas") baseId = "pijama";
    return { baseId, baseQuantity: 1, paperQuantity: 1 };
}

function sanitizeProductRecipe(recipe, inventory = state.inventory) {
    const invList = Array.isArray(inventory) ? inventory : [];
    const hasInventory = invList.length > 0;
    const existsInInventory = id => Boolean(id) && (!hasInventory || invList.some(entry => String(entry.id) === String(id)));
    const rawBaseId = String(recipe?.baseId || "").trim();
    const baseId = existsInInventory(rawBaseId) ? rawBaseId : "";
    const parsedBaseQty = Number(recipe?.baseQuantity);
    const baseQuantity = baseId
        ? (Number.isFinite(parsedBaseQty) && parsedBaseQty > 0 ? Number(parsedBaseQty.toFixed(2)) : 1)
        : 0;
    const parsedPaperQty = Number(recipe?.paperQuantity);
    const paperAllowed = existsInInventory("papel-a4") && baseId !== "papel-a4";
    const paperQuantity = paperAllowed && Number.isFinite(parsedPaperQty) && parsedPaperQty > 0
        ? Number(parsedPaperQty.toFixed(2))
        : 0;
    const parsedUnitCost = Number(recipe?.unitCost);
    const unitCost = Number.isFinite(parsedUnitCost) && parsedUnitCost >= 0
        ? Number(parsedUnitCost.toFixed(2))
        : null;
    return {
        baseId,
        baseQuantity,
        paperQuantity,
        ...(unitCost !== null ? { unitCost } : {})
    };
}

function getProductUnitProductionCost(product, recipe = null) {
    const activeRecipe = recipe || (product ? getProductRecipe(product) : null);
    const explicitProductCost = Number(product?.costoProduccion ?? product?.productionCost);
    if (Number.isFinite(explicitProductCost) && explicitProductCost >= 0) {
        return Number(explicitProductCost.toFixed(2));
    }
    const explicitRecipeCost = Number(activeRecipe?.unitCost);
    if (Number.isFinite(explicitRecipeCost) && explicitRecipeCost >= 0) {
        return Number(explicitRecipeCost.toFixed(2));
    }
    return getEstimatedProductionCost(Math.max(0, Number(product?.precio || 0)));
}

function getProductRecipe(product) {
    const saved = state.productRecipes[String(product?.id || "")];
    return sanitizeProductRecipe(saved || getDefaultRecipe(product || {}), state.inventory);
}

function getItemConsumption(item, manualBaseId = "auto") {
    const defaultRecipe = sanitizeProductRecipe(
        state.productRecipes[String(item?.productId || "")] || getDefaultRecipe(item || {}),
        state.inventory
    );
    const recipe = manualBaseId !== "auto"
        ? sanitizeProductRecipe({ ...defaultRecipe, baseId: manualBaseId, baseQuantity: 1 }, state.inventory)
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
    document.documentElement.classList.add("admin-modal-open");
    document.body.classList.add("admin-modal-open");
    document.body.style.overflow = "hidden";
    modal.scrollTop = 0;
    modal.querySelectorAll(".admin-modal-card, .admin-modal-body, .admin-form, form").forEach(el => {
        el.scrollTop = 0;
    });
    const focusTarget = modal.querySelector(focusSelector || "input,select,button");
    if (focusTarget) {
        try {
            focusTarget.focus({ preventScroll: true });
        } catch {
            focusTarget.focus();
        }
    }
}

function closeModal(modal) {
    if (!modal) return;
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
    if (!document.querySelector(".admin-modal.is-open")) {
        document.documentElement.classList.remove("admin-modal-open");
        document.body.classList.remove("admin-modal-open");
        document.body.style.overflow = "";
    }
    const targetFocus = modal._previousFocus?.isConnected ? modal._previousFocus : state.lastFocusedElement;
    if (targetFocus?.isConnected) {
        try {
            targetFocus.focus({ preventScroll: true });
        } catch {
            targetFocus.focus();
        }
    }
}

function populateProductCategoryOptions(selectedCategory = "") {
    const select = document.getElementById("product-category");
    if (!select) return;
    const baseNames = getCatalogTaxonomy().map(item => item.name);
    const seen = new Set(baseNames.map(n => n.toLowerCase()));
    const dynamicNames = [];

    (Array.isArray(state.products) ? state.products : []).forEach(p => {
        const cat = String(p?.categoria || "").trim();
        const lower = cat.toLowerCase();
        if (cat && lower !== "otros" && lower !== "termos" && lower !== "termo" && !seen.has(lower)) {
            seen.add(lower);
            dynamicNames.push(cat);
        }
    });
    const normalizedSelected = selectedCategory && (selectedCategory.toLowerCase() === "termos" || selectedCategory.toLowerCase() === "termo")
        ? "Tomatodos"
        : selectedCategory;
    if (normalizedSelected && normalizedSelected !== "__nueva__" && normalizedSelected.toLowerCase() !== "otros" && !seen.has(normalizedSelected.toLowerCase())) {
        dynamicNames.push(normalizedSelected);
    }
    dynamicNames.sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" }));

    select.replaceChildren();
    const emptyOpt = document.createElement("option");
    emptyOpt.value = "";
    emptyOpt.textContent = "Selecciona una categoría";
    select.appendChild(emptyOpt);

    [...baseNames, ...dynamicNames].forEach(name => {
        const opt = document.createElement("option");
        opt.value = name;
        opt.textContent = name;
        select.appendChild(opt);
    });

    const newOpt = document.createElement("option");
    newOpt.value = "__nueva__";
    newOpt.textContent = "+ Nueva categoría...";
    select.appendChild(newOpt);
    select.value = normalizedSelected && normalizedSelected.toLowerCase() !== "otros" ? normalizedSelected : "";
}

function getAllManagedCategoryNames() {
    const baseNames = getCatalogTaxonomy().map(item => item.name);
    const seen = new Set(baseNames.map(name => normalizeText(name)));
    const extraNames = [];
    state.products.forEach(product => {
        const cat = String(product?.categoria || "").trim();
        const key = normalizeText(cat);
        if (cat && key !== "otros" && !seen.has(key)) {
            seen.add(key);
            extraNames.push(cat);
        }
    });
    extraNames.sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" }));
    return [...baseNames, ...extraNames];
}

function getManagedSubcategoriesForCategory(categoryName) {
    const targetKey = normalizeText(categoryName);
    if (!targetKey) return [];
    const match = getCatalogTaxonomy().find(item => normalizeText(item.name) === targetKey);
    const list = Array.isArray(match?.subcategories) ? [...match.subcategories] : [];
    const seen = new Set(list.map(sub => normalizeText(sub)));
    state.products.forEach(product => {
        if (normalizeText(product?.categoria || "") !== targetKey) return;
        const sub = String(product?.subcategoria || "").trim();
        const subKey = normalizeText(sub);
        if (sub && !seen.has(subKey)) {
            seen.add(subKey);
            list.push(sub);
        }
    });
    return list;
}

function saveManagedSubcategories(categoryName, nextList) {
    if (typeof window.saveSubliCategorySubcategories === "function") {
        window.saveSubliCategorySubcategories(categoryName, nextList);
    }
    const productCatSelect = document.getElementById("product-category");
    const productSubSelect = document.getElementById("product-subcategory");
    if (productCatSelect && normalizeText(productCatSelect.value) === normalizeText(categoryName)) {
        populateProductSubcategories(productCatSelect.value, productSubSelect?.value || "");
    }
}

async function syncProductsSubcategoryChange(categoryName, oldSub, newSub) {
    const catKey = normalizeText(categoryName);
    const oldSubKey = normalizeText(oldSub);
    const affected = state.products.filter(product =>
        normalizeText(product?.categoria || "") === catKey &&
        normalizeText(product?.subcategoria || "") === oldSubKey
    );
    if (!affected.length) return 0;

    affected.forEach(product => {
        product.subcategoria = newSub;
    });
    renderProducts();

    for (const product of affected) {
        if (!product?.id) continue;
        try {
            await fetchAdmin(`/api/productos/${product.id}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ...product, subcategoria: newSub })
            });
        } catch (error) {
            console.warn(`No se pudo sincronizar subcategoría en producto #${product.id}:`, error);
        }
    }
    return affected.length;
}

function setSubcatManagerMessage(text, isError = false) {
    const msg = document.getElementById("subcat-manager-message");
    if (!msg) return;
    msg.textContent = text || "";
    msg.classList.toggle("is-error", Boolean(isError));
}

function renderSubcategoriesManagerList(categoryName) {
    const listEl = document.getElementById("subcat-manager-list");
    if (!listEl) return;
    listEl.replaceChildren();

    const subcats = getManagedSubcategoriesForCategory(categoryName);
    if (!subcats.length) {
        const empty = document.createElement("li");
        empty.className = "subcat-manager-empty";
        empty.textContent = `Aún no hay subcategorías en "${categoryName}". Añade la primera arriba.`;
        listEl.appendChild(empty);
        return;
    }

    const catKey = normalizeText(categoryName);
    subcats.forEach(subName => {
        const subKey = normalizeText(subName);
        const usageCount = state.products.filter(product =>
            normalizeText(product?.categoria || "") === catKey &&
            normalizeText(product?.subcategoria || "") === subKey
        ).length;

        const li = document.createElement("li");
        li.className = "subcat-manager-item";

        const main = document.createElement("div");
        main.className = "subcat-item-main";
        const nameSpan = document.createElement("span");
        nameSpan.className = "subcat-item-name";
        nameSpan.textContent = subName;
        const countBadge = document.createElement("span");
        countBadge.className = "subcat-item-count";
        countBadge.textContent = `${usageCount} ${usageCount === 1 ? "prod." : "prods."}`;
        main.append(nameSpan, countBadge);

        const actions = document.createElement("div");
        actions.className = "subcat-item-actions";

        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "subcat-row-btn";
        editBtn.innerHTML = '<i class="fa-regular fa-pen-to-square" aria-hidden="true"></i> Editar';

        const deleteBtn = document.createElement("button");
        deleteBtn.type = "button";
        deleteBtn.className = "subcat-row-btn is-delete";
        deleteBtn.innerHTML = '<i class="fa-regular fa-trash-can" aria-hidden="true"></i> Eliminar';

        editBtn.addEventListener("click", () => {
            const input = document.createElement("input");
            input.type = "text";
            input.className = "subcat-item-edit-input";
            input.maxLength = 60;
            input.value = subName;

            const saveBtn = document.createElement("button");
            saveBtn.type = "button";
            saveBtn.className = "subcat-row-btn is-save";
            saveBtn.textContent = "Guardar";

            const cancelBtn = document.createElement("button");
            cancelBtn.type = "button";
            cancelBtn.className = "subcat-row-btn";
            cancelBtn.textContent = "Cancelar";

            const commitRename = async () => {
                const nextName = input.value.trim();
                if (!nextName) {
                    setSubcatManagerMessage("El nombre de la subcategoría no puede quedar vacío.", true);
                    input.focus();
                    return;
                }
                const nextKey = normalizeText(nextName);
                const currentList = getManagedSubcategoriesForCategory(categoryName);
                const duplicate = currentList.some(item => normalizeText(item) === nextKey && normalizeText(item) !== subKey);
                if (duplicate) {
                    setSubcatManagerMessage(`Ya existe una subcategoría llamada "${nextName}" en ${categoryName}.`, true);
                    input.focus();
                    return;
                }
                const updatedList = currentList.map(item => (normalizeText(item) === subKey ? nextName : item));
                saveManagedSubcategories(categoryName, updatedList);
                const updatedCount = await syncProductsSubcategoryChange(categoryName, subName, nextName);
                setSubcatManagerMessage(
                    updatedCount
                        ? `Subcategoría renombrada a "${nextName}" (${updatedCount} ${updatedCount === 1 ? "producto actualizado" : "productos actualizados"}).`
                        : `Subcategoría renombrada a "${nextName}".`
                );
                renderSubcategoriesManagerList(categoryName);
            };

            saveBtn.addEventListener("click", commitRename);
            cancelBtn.addEventListener("click", () => renderSubcategoriesManagerList(categoryName));
            input.addEventListener("keydown", e => {
                if (e.key === "Enter") {
                    e.preventDefault();
                    commitRename();
                } else if (e.key === "Escape") {
                    e.preventDefault();
                    renderSubcategoriesManagerList(categoryName);
                }
            });

            main.replaceChildren(input);
            actions.replaceChildren(saveBtn, cancelBtn);
            input.focus();
            input.select();
        });

        let confirmDelete = false;
        let confirmTimer = null;
        deleteBtn.addEventListener("click", async () => {
            if (!confirmDelete) {
                confirmDelete = true;
                deleteBtn.classList.add("is-confirming");
                deleteBtn.textContent = "¿Confirmar?";
                confirmTimer = window.setTimeout(() => {
                    confirmDelete = false;
                    deleteBtn.classList.remove("is-confirming");
                    deleteBtn.innerHTML = '<i class="fa-regular fa-trash-can" aria-hidden="true"></i> Eliminar';
                }, 3200);
                return;
            }
            if (confirmTimer) window.clearTimeout(confirmTimer);
            const updatedList = getManagedSubcategoriesForCategory(categoryName)
                .filter(item => normalizeText(item) !== subKey);
            saveManagedSubcategories(categoryName, updatedList);
            const clearedCount = await syncProductsSubcategoryChange(categoryName, subName, "");
            setSubcatManagerMessage(
                clearedCount
                    ? `Subcategoría "${subName}" eliminada (limpiada en ${clearedCount} ${clearedCount === 1 ? "producto" : "productos"}).`
                    : `Subcategoría "${subName}" eliminada.`
            );
            renderSubcategoriesManagerList(categoryName);
        });

        actions.append(editBtn, deleteBtn);
        li.append(main, actions);
        listEl.appendChild(li);
    });
}

function refreshTaxonomyViewsAfterChange(preferredProductCategory = null) {
    renderProductCategoryPills();
    const productCatSelect = document.getElementById("product-category");
    const productSubSelect = document.getElementById("product-subcategory");
    if (productCatSelect) {
        const nextProdCat = preferredProductCategory !== null ? preferredProductCategory : productCatSelect.value;
        populateProductCategoryOptions(nextProdCat);
        populateProductSubcategories(productCatSelect.value, productSubSelect?.value || "");
    }
}

async function syncProductsCategoryRename(oldCategory, newCategory) {
    const oldKey = normalizeText(oldCategory);
    const affected = state.products.filter(product => normalizeText(product?.categoria || "") === oldKey);
    if (!affected.length) return 0;

    affected.forEach(product => {
        product.categoria = newCategory;
    });
    if (normalizeText(state.productCategory) === oldKey) {
        state.productCategory = newCategory;
    }
    renderProducts();

    for (const product of affected) {
        if (!product?.id) continue;
        try {
            await fetchAdmin(`/api/productos/${product.id}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ...product, categoria: newCategory })
            });
        } catch (error) {
            console.warn(`No se pudo sincronizar categoría en producto #${product.id}:`, error);
        }
    }
    return affected.length;
}

function resetCategoryDeleteConfirmation() {
    const delBtn = document.getElementById("subcat-delete-cat-btn");
    if (!delBtn) return;
    delete delBtn.dataset.confirming;
    delBtn.classList.remove("is-confirming");
    delBtn.innerHTML = '<i class="fa-regular fa-trash-can" aria-hidden="true"></i> Eliminar';
}

function populateSubcatManagerCategories(preferredCategory = "") {
    const catSelect = document.getElementById("subcat-manager-category");
    if (!catSelect) return "";
    const categories = getAllManagedCategoryNames();
    catSelect.replaceChildren();
    categories.forEach(cat => catSelect.add(new Option(cat, cat)));

    const preferredKey = normalizeText(preferredCategory);
    const matched = preferredKey && preferredCategory !== "__nueva__" && preferredCategory !== "Todos"
        ? categories.find(cat => normalizeText(cat) === preferredKey)
        : "";
    catSelect.value = matched || categories[0] || "";
    resetCategoryDeleteConfirmation();
    return catSelect.value;
}

function openSubcategoriesManager(preferredCategory = "") {
    if (!subcategoriesModal) return;
    const newInput = document.getElementById("subcat-manager-new");
    const newCatForm = document.getElementById("subcat-new-cat-form");
    const renameCatForm = document.getElementById("subcat-rename-cat-form");
    if (newCatForm) newCatForm.hidden = true;
    if (renameCatForm) renameCatForm.hidden = true;

    const selected = populateSubcatManagerCategories(preferredCategory);
    if (newInput) newInput.value = "";
    setSubcatManagerMessage("");
    renderSubcategoriesManagerList(selected);
    openModal(subcategoriesModal, "#subcat-manager-new");
}

function populateProductSubcategories(category, selectedSubcategory = "") {
    const select = document.getElementById("product-subcategory");
    const field = document.getElementById("product-subcategory-field");
    const newCatInput = document.getElementById("product-new-category");
    const customSubInput = document.getElementById("product-custom-subcategory");
    const customToggle = document.getElementById("product-custom-taxonomy-toggle");
    if (!select) return;

    const isNewCategory = category === "__nueva__";
    if (newCatInput) {
        newCatInput.required = isNewCategory;
        if (!isNewCategory) newCatInput.value = "";
    }
    if (isNewCategory && customToggle) {
        customToggle.open = true;
    }

    const taxonomy = getCatalogTaxonomy();
    const normalizedCat = String(category || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
    const match = taxonomy.find(item =>
        String(item.name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase() === normalizedCat
    );
    const baseSubcategories = Array.isArray(match?.subcategories) ? [...match.subcategories] : [];
    const seenSubKeys = new Set(baseSubcategories.map(sub => normalizeText(sub)));
    if (normalizedCat && !isNewCategory) {
        state.products.forEach(item => {
            const itemCatKey = normalizeText(item?.categoria || "");
            const itemSub = String(item?.subcategoria || "").trim();
            const itemSubKey = normalizeText(itemSub);
            if (itemCatKey === normalizedCat && itemSub && !seenSubKeys.has(itemSubKey)) {
                seenSubKeys.add(itemSubKey);
                baseSubcategories.push(itemSub);
            }
        });
    }

    select.replaceChildren();
    const defaultOption = document.createElement("option");
    defaultOption.value = "";
    defaultOption.textContent = "Sin subcategoría";
    select.appendChild(defaultOption);

    if (isNewCategory) {
        select.disabled = true;
        select.value = "";
        if (field) field.hidden = false;
        if (customSubInput && selectedSubcategory) customSubInput.value = selectedSubcategory;
        return;
    }

    baseSubcategories.forEach(sub => {
        const option = document.createElement("option");
        option.value = sub;
        option.textContent = sub;
        select.appendChild(option);
    });

    const trimmedSelected = String(selectedSubcategory || "").trim();
    if (trimmedSelected && !seenSubKeys.has(normalizeText(trimmedSelected))) {
        const customOption = document.createElement("option");
        customOption.value = trimmedSelected;
        customOption.textContent = trimmedSelected;
        select.appendChild(customOption);
    }

    select.disabled = false;
    select.value = trimmedSelected || "";
    if (field) field.hidden = false;
    if (customSubInput) customSubInput.value = "";
}

const ADMIN_COLOR_OPTIONS = [
    { name: "Negro", hex: "#1b1b1f" },
    { name: "Blanco", hex: "#f6f4ef" },
    { name: "Rojo", hex: "#c81e2b" },
    { name: "Azul", hex: "#2563eb" },
    { name: "Rosado", hex: "#f08cb4" },
    { name: "Crema", hex: "#efe6d5" },
    { name: "Verde", hex: "#1f6f4a" },
    { name: "Plomo", hex: "#7b8089" },
    { name: "Amarillo", hex: "#facc15" }
];

function normalizeAdminColorName(rawName) {
    const trimmed = String(rawName || "").trim();
    if (!trimmed) return "";
    const key = trimmed.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    if (key === "azul marino" || key === "azul") return "Azul";
    return trimmed;
}
let currentProductGallery = [];

function parseProductJsonList(raw) {
    if (Array.isArray(raw)) return raw.map(v => String(v || "").trim()).filter(Boolean);
    if (typeof raw !== "string" || !raw.trim()) return [];
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed.map(v => String(v || "").trim()).filter(Boolean) : [];
    } catch {
        return raw.split(",").map(v => v.trim()).filter(Boolean);
    }
}

function getVariantPresetsForCategory(category) {
    const key = String(category || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
    if (key === "polos" || key === "poleras" || key === "bodies") return ["S", "M", "L", "XL"];
    if (key === "gorros") return ["Niños", "Adultos"];
    if (key === "tomatodos") return ["500 ml", "600 ml", "Aluminio"];
    if (key === "tazas" || key === "cojines" || key === "especial navidad") return [];
    return [];
}

function normalizePricingTaxonomyKey(value) {
    return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
}

function categorySupportsSizeBlockPricing(category, subcategory = "") {
    const catKey = normalizePricingTaxonomyKey(category);
    const subKey = normalizePricingTaxonomyKey(subcategory);
    if (catKey === "polos" || catKey === "poleras" || catKey === "bodies" || catKey.includes("polo")) {
        return true;
    }
    if (catKey.includes("navidad") && (subKey.includes("polo") || subKey.includes("polera") || subKey.includes("pijama"))) {
        return true;
    }
    return false;
}

function categorySupportsMugCapacityPricing(category, subcategory = "") {
    const catKey = normalizePricingTaxonomyKey(category);
    const subKey = normalizePricingTaxonomyKey(subcategory);
    if (catKey === "tazas" || catKey.includes("taza")) {
        return true;
    }
    if (catKey.includes("navidad") && subKey.includes("taza")) {
        return true;
    }
    return false;
}

function parseSizeBlockPrices(raw) {
    const empty = { ninos: null, adultosBase: null, xl: null, xxl: null, oz11: null, oz15: null };
    if (!raw) return empty;
    let obj = raw;
    if (typeof raw === "string") {
        const trimmed = raw.trim();
        if (!trimmed || trimmed === "{}") return empty;
        try {
            obj = JSON.parse(trimmed);
        } catch {
            return empty;
        }
    }
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return empty;
    const toPrice = val => {
        if (val === null || val === undefined || String(val).trim() === "") return null;
        const num = Number(val);
        return Number.isFinite(num) && num > 0 ? Number(num.toFixed(2)) : null;
    };
    return {
        ninos: toPrice(obj.ninos),
        adultosBase: toPrice(obj.adultosBase),
        xl: toPrice(obj.xl),
        xxl: toPrice(obj.xxl),
        oz11: toPrice(obj.oz11),
        oz15: toPrice(obj.oz15)
    };
}

function renderProductSizeBlockPrices(category, rawPrices = null, subcategory = null) {
    const group = document.getElementById("product-size-prices-group");
    const mugGroup = document.getElementById("product-mug-prices-group");
    const inputNinos = document.getElementById("product-price-ninos");
    const inputAdultos = document.getElementById("product-price-adultos-base");
    const inputXl = document.getElementById("product-price-xl");
    const inputXxl = document.getElementById("product-price-xxl");
    const inputMug11 = document.getElementById("product-price-mug-11oz");
    const inputMug15 = document.getElementById("product-price-mug-15oz");

    const resolvedSubcategory = subcategory !== null
        ? subcategory
        : (document.getElementById("product-custom-subcategory")?.value?.trim() || document.getElementById("product-subcategory")?.value || "");

    const parsed = parseSizeBlockPrices(rawPrices);
    const hasSavedSizePrices = [parsed.ninos, parsed.adultosBase, parsed.xl, parsed.xxl].some(v => v !== null);
    const hasSavedMugPrices = [parsed.oz11, parsed.oz15].some(v => v !== null);
    const isMugCat = categorySupportsMugCapacityPricing(category, resolvedSubcategory);
    const isSizeCat = categorySupportsSizeBlockPricing(category, resolvedSubcategory);

    if (mugGroup) {
        mugGroup.hidden = !(isMugCat || (!isSizeCat && hasSavedMugPrices));
    }
    if (group) {
        const hasVariantsChecked = document.querySelectorAll("#product-variants-checks input[type='checkbox']:checked").length > 0;
        const shouldShowSizes = !isMugCat && (isSizeCat || hasSavedSizePrices || hasVariantsChecked);
        group.hidden = !shouldShowSizes;
    }

    if (rawPrices !== undefined) {
        if (inputNinos) inputNinos.value = parsed.ninos != null ? String(parsed.ninos) : "";
        if (inputAdultos) inputAdultos.value = parsed.adultosBase != null ? String(parsed.adultosBase) : "";
        if (inputXl) inputXl.value = parsed.xl != null ? String(parsed.xl) : "";
        if (inputXxl) inputXxl.value = parsed.xxl != null ? String(parsed.xxl) : "";
        if (inputMug11) inputMug11.value = parsed.oz11 != null ? String(parsed.oz11) : "";
        if (inputMug15) inputMug15.value = parsed.oz15 != null ? String(parsed.oz15) : "";
    }
}

function readProductSizeBlockPricesFromForm() {
    const readPositive = id => {
        const raw = document.getElementById(id)?.value;
        if (raw === null || raw === undefined || String(raw).trim() === "") return null;
        const num = Number(raw);
        return Number.isFinite(num) && num > 0 ? Number(num.toFixed(2)) : null;
    };
    const mugGroup = document.getElementById("product-mug-prices-group");
    if (mugGroup && !mugGroup.hidden) {
        const result = {};
        const oz11 = readPositive("product-price-mug-11oz");
        const oz15 = readPositive("product-price-mug-15oz");
        if (oz11 !== null) result.oz11 = oz11;
        if (oz15 !== null) result.oz15 = oz15;
        return JSON.stringify(result);
    }
    const group = document.getElementById("product-size-prices-group");
    if (!group || group.hidden) return "{}";
    const result = {};
    const ninos = readPositive("product-price-ninos");
    const adultosBase = readPositive("product-price-adultos-base");
    const xl = readPositive("product-price-xl");
    const xxl = readPositive("product-price-xxl");
    if (ninos !== null) result.ninos = ninos;
    if (adultosBase !== null) result.adultosBase = adultosBase;
    if (xl !== null) result.xl = xl;
    if (xxl !== null) result.xxl = xxl;
    return JSON.stringify(result);
}

function renderProductVariantCheckboxes(category, selectedList = null) {
    const group = document.getElementById("product-variants-group");
    const container = document.getElementById("product-variants-checks");
    if (!group || !container) return;
    const presets = getVariantPresetsForCategory(category);
    container.replaceChildren();
    if (!presets.length) {
        group.hidden = true;
        return;
    }
    group.hidden = false;
    const chosen = Array.isArray(selectedList) ? new Set(selectedList) : new Set(presets);
    presets.forEach(variant => {
        const label = document.createElement("label");
        const checked = chosen.has(variant);
        label.className = `admin-check-pill${checked ? " is-checked" : ""}`;
        const input = document.createElement("input");
        input.type = "checkbox";
        input.value = variant;
        input.checked = checked;
        input.addEventListener("change", () => label.classList.toggle("is-checked", input.checked));
        label.append(input, document.createTextNode(variant));
        container.appendChild(label);
    });
}

function renderProductColorCheckboxes(selectedList = []) {
    const container = document.getElementById("product-colors-checks");
    if (!container) return;
    const chosen = new Set(
        (Array.isArray(selectedList) ? selectedList : [])
            .map(normalizeAdminColorName)
            .filter(Boolean)
    );
    container.replaceChildren();
    ADMIN_COLOR_OPTIONS.forEach(color => {
        const label = document.createElement("label");
        const checked = chosen.has(color.name);
        label.className = `admin-check-pill${checked ? " is-checked" : ""}`;
        const input = document.createElement("input");
        input.type = "checkbox";
        input.value = color.name;
        input.checked = checked;
        input.addEventListener("change", () => label.classList.toggle("is-checked", input.checked));
        const dot = document.createElement("span");
        dot.className = "admin-color-dot";
        dot.style.setProperty("--dot-color", color.hex);
        dot.setAttribute("aria-hidden", "true");
        label.append(input, dot, document.createTextNode(color.name));
        container.appendChild(label);
    });
}

const GALLERY_SLOT_LABELS = ["Foto Principal", "Toma 2", "Toma 3", "Toma 4"];
let productGallerySlots = [
    { existingName: "", file: null, objectUrl: "" },
    { existingName: "", file: null, objectUrl: "" },
    { existingName: "", file: null, objectUrl: "" },
    { existingName: "", file: null, objectUrl: "" }
];

function resolveAdminGalleryPreviewUrl(imageName) {
    if (!imageName) return "";
    if (/^https?:\/\//i.test(imageName) || /^data:image\//i.test(imageName) || /^blob:/i.test(imageName)) return imageName;
    if (/^\/?assets\//i.test(imageName)) return imageName.replace(/^\/+/, "");
    return `assets/${imageName.replace(/^\/+/, "")}`;
}

function renderProductGallerySlots() {
    productGallerySlots.forEach((slot, idx) => {
        const slotEl = document.querySelector(`[data-gallery-slot="${idx}"]`);
        if (!slotEl) return;
        const preview = slotEl.querySelector("[data-slot-preview]");
        const removeBtn = slotEl.querySelector(`[data-slot-remove="${idx}"]`);
        const src = slot.objectUrl || resolveAdminGalleryPreviewUrl(slot.existingName);
        if (preview) {
            preview.replaceChildren();
            if (src) {
                const img = document.createElement("img");
                img.src = src;
                img.alt = GALLERY_SLOT_LABELS[idx] || `Foto ${idx + 1}`;
                preview.appendChild(img);
            } else {
                preview.innerHTML = `<i class="fa-regular fa-image" aria-hidden="true"></i><span>${GALLERY_SLOT_LABELS[idx] || `Toma ${idx + 1}`}</span>`;
            }
        }
        if (removeBtn) removeBtn.hidden = !src;
    });
}

let productGallerySlotTokens = [0, 0, 0, 0];

function resetProductGallerySlots(mainImage = "", existingImages = []) {
    productGallerySlots.forEach((slot, idx) => {
        productGallerySlotTokens[idx] = (productGallerySlotTokens[idx] || 0) + 1;
        if (slot.objectUrl) URL.revokeObjectURL(slot.objectUrl);
    });
    const extras = Array.isArray(existingImages) ? existingImages.slice(0, 3) : [];
    const allNames = [String(mainImage || "").trim(), extras[0] || "", extras[1] || "", extras[2] || ""];
    productGallerySlots = [0, 1, 2, 3].map(idx => ({
        existingName: allNames[idx] || "",
        file: null,
        standardizedFile: null,
        standardizedPromise: null,
        objectUrl: ""
    }));
    document.querySelectorAll("[data-slot-input]").forEach(input => { input.value = ""; });
    renderProductGallerySlots();
}

document.getElementById("product-gallery-slots")?.addEventListener("change", event => {
    const input = event.target.closest?.("[data-slot-input]");
    if (!input) return;
    const idx = Number(input.dataset.slotInput);
    const file = input.files?.[0];
    if (!file || !productGallerySlots[idx]) return;
    try {
        validateImageUploadFile(file, { allowSvg: false });
    } catch (error) {
        productFormMessage.textContent = error.message || "Selecciona una imagen JPG, PNG o WEBP válida.";
        input.value = "";
        return;
    }
    productGallerySlotTokens[idx] = (productGallerySlotTokens[idx] || 0) + 1;
    const currentToken = productGallerySlotTokens[idx];
    if (productGallerySlots[idx].objectUrl) URL.revokeObjectURL(productGallerySlots[idx].objectUrl);
    const standardizedPromise = optimizarImagenAWebP(file, PRODUCT_SQUARE_IMAGE_OPTIONS);
    productGallerySlots[idx] = {
        existingName: "",
        file,
        standardizedFile: null,
        standardizedPromise,
        objectUrl: URL.createObjectURL(file)
    };
    renderProductGallerySlots();

    standardizedPromise.then(standardizedFile => {
        if (productGallerySlotTokens[idx] !== currentToken || !productGallerySlots[idx]) return;
        if (productGallerySlots[idx].objectUrl) URL.revokeObjectURL(productGallerySlots[idx].objectUrl);
        productGallerySlots[idx].standardizedFile = standardizedFile;
        productGallerySlots[idx].standardizedPromise = null;
        productGallerySlots[idx].objectUrl = URL.createObjectURL(standardizedFile);
        renderProductGallerySlots();
    }).catch(error => {
        if (productGallerySlotTokens[idx] !== currentToken || !productGallerySlots[idx]) return;
        productGallerySlots[idx].standardizedPromise = null;
        if (productFormMessage) {
            productFormMessage.textContent = error?.message || "No se pudo estandarizar la imagen.";
        }
    });
});

document.getElementById("product-gallery-slots")?.addEventListener("click", event => {
    const removeBtn = event.target.closest?.("[data-slot-remove]");
    if (!removeBtn) return;
    const idx = Number(removeBtn.dataset.slotRemove);
    if (!productGallerySlots[idx]) return;
    productGallerySlotTokens[idx] = (productGallerySlotTokens[idx] || 0) + 1;
    if (productGallerySlots[idx].objectUrl) URL.revokeObjectURL(productGallerySlots[idx].objectUrl);
    productGallerySlots[idx] = { existingName: "", file: null, standardizedFile: null, standardizedPromise: null, objectUrl: "" };
    const input = document.querySelector(`[data-slot-input="${idx}"]`);
    if (input) input.value = "";
    renderProductGallerySlots();
});

function openProductForm(product = null) {
    productForm.reset();
    populateInventorySelectors();
    document.getElementById("product-id").value = product ? String(product.id) : "";
    document.getElementById("product-name").value = product?.nombre || "";
    const customTaxonomyToggle = document.getElementById("product-custom-taxonomy-toggle");
    if (customTaxonomyToggle) customTaxonomyToggle.open = false;
    populateProductCategoryOptions(product?.categoria || "");
    populateProductSubcategories(product?.categoria || "", product?.subcategoria || "");
    resetProductGallerySlots(product?.imagen || "", parseProductJsonList(product?.imagenesAdicionales || product?.galeriaJson));
    const hasSavedVariants = typeof product?.variantesJson === "string" && product.variantesJson.trim().length > 0;
    renderProductVariantCheckboxes(product?.categoria || "", hasSavedVariants ? parseProductJsonList(product.variantesJson) : null);
    renderProductSizeBlockPrices(product?.categoria || "", product?.preciosTallasJson || "{}", product?.subcategoria || "");
    renderProductColorCheckboxes(parseProductJsonList(product?.coloresJson));
    const personalizableCheck = document.getElementById("product-personalizable");
    if (personalizableCheck) personalizableCheck.checked = product ? product.personalizable !== false : true;
    document.getElementById("product-description").value = product?.descripcion || "";
    document.getElementById("product-price").value = product?.precio ?? "";
    const previousPriceInput = document.getElementById("product-previous-price");
    if (previousPriceInput) {
        previousPriceInput.value = product?.precioAnterior != null && Number(product.precioAnterior) > Number(product.precio || 0)
            ? String(product.precioAnterior)
            : "";
    }
    actualizarPreviewDescuentoAdmin();
    const recipeAccordion = document.getElementById("product-recipe-accordion");
    if (recipeAccordion) recipeAccordion.open = false;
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
    const deleteOrderBtn = document.getElementById("order-delete-btn");
    if (deleteOrderBtn) {
        deleteOrderBtn.hidden = !existingOrder;
        deleteOrderBtn.disabled = false;
        deleteOrderBtn.innerHTML = '<i class="fa-regular fa-trash-can" aria-hidden="true"></i> Eliminar pedido';
    }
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
    const normalized = normalizeDesign(design);
    if (!normalized) return;
    const artWrap = designPreviewModal?.querySelector(".design-preview-art");
    const hasImage = isDesignImageAvailable(normalized);
    if (artWrap) {
        if (hasImage) {
            const image = document.createElement("img");
            image.id = "design-preview-image";
            image.src = getProductImageUrl(normalized.image);
            image.alt = normalized.name;
            image.loading = "lazy";
            image.decoding = "async";
            image.addEventListener("error", () => {
                artWrap.replaceChildren(createDesignImageFallbackElement({ broken: true }));
                const dlBtn = document.getElementById("design-preview-download");
                if (dlBtn) dlBtn.disabled = true;
            }, { once: true });
            artWrap.replaceChildren(image);
        } else {
            artWrap.replaceChildren(createDesignImageFallbackElement({ broken: false }));
        }
    }
    document.getElementById("design-preview-name").textContent = normalized.name;
    const statusEl = document.getElementById("design-preview-status");
    if (statusEl) statusEl.textContent = normalized.status;
    document.getElementById("design-preview-category").textContent = normalized.category || "Sin categoría";
    document.getElementById("design-preview-product").textContent = normalized.productName || "Sin producto asociado";
    document.getElementById("design-preview-notes").textContent = normalized.notes || "Sin notas adicionales.";
    document.getElementById("design-preview-use").dataset.id = normalized.id;
    document.getElementById("design-preview-delete").dataset.id = normalized.id;
    const editBtn = document.getElementById("design-preview-edit");
    if (editBtn) editBtn.dataset.id = normalized.id;
    const downloadBtn = document.getElementById("design-preview-download");
    if (downloadBtn) {
        downloadBtn.dataset.id = normalized.id;
        downloadBtn.disabled = !hasImage;
    }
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

async function deleteDesign(id) {
    if (!window.confirm("¿Eliminar este diseño de la biblioteca?")) return;
    try {
        await deleteDesignFromServer(id);
        state.designs = state.designs.filter(item => String(item.id) !== String(id));
        if (designPreviewModal.classList.contains("is-open")) {
            closeModal(designPreviewModal);
        }
        renderAllViews();
        showAdminToast("Diseño eliminado de la biblioteca.", "success", 3000);
    } catch (error) {
        console.error("No se pudo eliminar el diseño.", error);
        showAdminToast(error.message || "No se pudo eliminar el diseño en el servidor.", "error", 4000);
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
        allowSvg: false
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

function renameImageFilename(filename, extension = "jpg") {
    const raw = String(filename || "imagen").trim();
    const base = raw.replace(/^.*[\\/]/, "").replace(/\.[^.]+$/, "") || "imagen";
    return `${base}.${extension}`;
}

function canvasHasTransparency(context, width, height) {
    try {
        const data = context.getImageData(0, 0, width, height).data;
        for (let i = 3; i < data.length; i += 4) {
            if (data[i] < 255) return true;
        }
    } catch {
        return false;
    }
    return false;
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

const PRODUCT_SQUARE_IMAGE_OPTIONS = { maxWidth: 1080, quality: 0.92, squareSize: 0 };

async function optimizarImagenAWebP(file, { maxWidth = 1200, quality = 0.92, squareSize = 0 } = {}) {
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

        const isSquareStandard = Number.isFinite(squareSize) && squareSize > 0;
        const scale = isSquareStandard
            ? Math.min(squareSize / naturalWidth, squareSize / naturalHeight)
            : (naturalWidth > maxWidth ? maxWidth / naturalWidth : 1);
        const drawWidth = Math.max(1, Math.round(naturalWidth * scale));
        const drawHeight = Math.max(1, Math.round(naturalHeight * scale));
        const targetWidth = isSquareStandard ? Math.round(squareSize) : drawWidth;
        const targetHeight = isSquareStandard ? Math.round(squareSize) : drawHeight;

        const canvas = document.createElement("canvas");
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const context = canvas.getContext("2d", { colorSpace: "srgb" }) || canvas.getContext("2d");
        if (!context || typeof canvas.toBlob !== "function") {
            return file;
        }
        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = "high";

        let targetMime = "image/jpeg";
        let targetExt = "jpg";
        let usePng = false;
        const sourceMime = String(file.type || "").toLowerCase();

        if (isSquareStandard) {
            context.fillStyle = "#FFFFFF";
            context.fillRect(0, 0, targetWidth, targetHeight);
            const offsetX = Math.round((targetWidth - drawWidth) / 2);
            const offsetY = Math.round((targetHeight - drawHeight) / 2);
            context.drawImage(image, offsetX, offsetY, drawWidth, drawHeight);
        } else {
            context.drawImage(image, 0, 0, targetWidth, targetHeight);
            const mayHaveAlpha = sourceMime === "image/png"
                || sourceMime === "image/webp"
                || /\.(png|webp)$/i.test(String(file.name || ""));
            usePng = mayHaveAlpha && canvasHasTransparency(context, targetWidth, targetHeight);
            targetMime = usePng ? "image/png" : "image/jpeg";
            targetExt = usePng ? "png" : "jpg";

            if (!usePng && mayHaveAlpha) {
                context.save();
                context.globalCompositeOperation = "destination-over";
                context.fillStyle = "#ffffff";
                context.fillRect(0, 0, targetWidth, targetHeight);
                context.restore();
            }
        }

        const outputBlob = await new Promise(resolve => {
            try {
                canvas.toBlob(blob => resolve(blob), targetMime, usePng ? undefined : quality);
            } catch {
                resolve(null);
            }
        });

        if (!outputBlob || outputBlob.type !== targetMime) {
            return file;
        }

        const sameFormat = (targetMime === "image/jpeg" && (sourceMime === "image/jpeg" || sourceMime === "image/jpg"))
            || (targetMime === "image/png" && sourceMime === "image/png");
        if (!isSquareStandard && sameFormat && scale === 1 && outputBlob.size >= file.size) {
            return file;
        }

        const outputName = renameImageFilename(file.name, targetExt);
        if (typeof File === "function") {
            return new File([outputBlob], outputName, {
                type: targetMime,
                lastModified: Date.now()
            });
        }
        outputBlob.name = outputName;
        return outputBlob;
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
        statsEl.textContent = "Optimizando imagen...";
        statsEl.classList.remove("is-error");
        statsEl.classList.add("is-pending");
        container.hidden = false;
    }

    entry.sourceFile = file;
    const optimizeOptions = key === "product"
        ? PRODUCT_SQUARE_IMAGE_OPTIONS
        : { maxWidth: 1200, quality: 0.92 };
    const optimizationPromise = optimizarImagenAWebP(file, optimizeOptions);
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
    return optimizarImagenAWebP(file, key === "product"
        ? PRODUCT_SQUARE_IMAGE_OPTIONS
        : { maxWidth: 1200, quality: 0.92 });
}

async function uploadProductImage(file, { alreadyOptimized = false } = {}) {
    const fileToUpload = alreadyOptimized ? file : await optimizarImagenAWebP(file, PRODUCT_SQUARE_IMAGE_OPTIONS);
    const formData = new FormData();
    formData.append("imagen", fileToUpload, fileToUpload.name || "imagen.jpg");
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
    return (await response.text()).trim();
}

async function compressProductImageToWebpDataUrl(file) {
    validateImageUploadFile(file, { allowSvg: false });
    const optimizedFile = await optimizarImagenAWebP(file, PRODUCT_SQUARE_IMAGE_OPTIONS);
    return fileToDataUrl(optimizedFile);
}

async function resolveStandardizedSlotDataUrl(slot) {
    if (!slot) return "";
    if (slot.standardizedFile) {
        return fileToDataUrl(slot.standardizedFile);
    }
    if (slot.standardizedPromise) {
        const readyFile = await slot.standardizedPromise;
        slot.standardizedFile = readyFile;
        slot.standardizedPromise = null;
        return fileToDataUrl(readyFile);
    }
    if (slot.file) {
        return compressProductImageToWebpDataUrl(slot.file);
    }
    return "";
}

function normalizeProductPayload(raw, { managedCategories = [], allowNewCategory = false } = {}) {
    const nombre = String(raw?.nombre || "").trim();
    if (!nombre) return { error: "Ingresa un nombre válido para el producto." };

    const parsedPrice = Number(raw?.precio);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
        return { error: "Ingresa un precio válido, igual o mayor que cero." };
    }
    const precio = Number(parsedPrice.toFixed(2));

    const rawPrev = raw?.precioAnterior;
    const parsedPrev = rawPrev !== null && rawPrev !== undefined && String(rawPrev).trim() !== "" ? Number(rawPrev) : null;
    const precioAnterior = Number.isFinite(parsedPrev) && parsedPrev > precio
        ? Number(parsedPrev.toFixed(2))
        : null;

    const rawCategory = String(raw?.categoria || "").trim();
    if (!rawCategory || normalizeText(rawCategory) === "otros") {
        return { error: "Ingresa o selecciona una categoría válida." };
    }
    const catList = Array.isArray(managedCategories) ? managedCategories : [];
    const matchedCategory = catList.find(cat => normalizeText(cat) === normalizeText(rawCategory));
    if (catList.length && !matchedCategory && !allowNewCategory) {
        return { error: `La categoría "${rawCategory}" no existe en el catálogo centralizado.` };
    }
    const categoria = matchedCategory || rawCategory;
    const subcategoria = String(raw?.subcategoria || "").trim();
    const imagen = String(raw?.imagen || "").trim();
    if (!imagen) {
        return { error: "Selecciona una Foto Principal para el producto." };
    }

    return {
        product: {
            nombre,
            categoria,
            subcategoria,
            galeriaJson: String(raw?.galeriaJson || "[]"),
            imagenesAdicionales: String(raw?.imagenesAdicionales || raw?.galeriaJson || "[]"),
            variantesJson: String(raw?.variantesJson || "[]"),
            coloresJson: String(raw?.coloresJson || "[]"),
            preciosTallasJson: String(raw?.preciosTallasJson || "{}"),
            personalizable: raw?.personalizable !== false,
            descripcion: String(raw?.descripcion || "").trim(),
            precio,
            precioAnterior,
            imagen,
            activo: raw?.activo !== false,
            destacado: raw?.destacado === true
        }
    };
}

async function submitProduct(event) {
    event.preventDefault();
    event.stopPropagation();
    const id = document.getElementById("product-id").value;
    const existing = id ? state.products.find(product => String(product.id) === id) : null;
    const originalSubmitLabel = productSubmit.textContent;
    productSubmit.disabled = true;
    productSubmit.textContent = "Guardando...";
    productFormMessage.textContent = "";

    try {
        const mainSlot = productGallerySlots[0] || { existingName: "", file: null };
        let image = mainSlot.existingName || "";
        if (mainSlot.file || mainSlot.standardizedFile || mainSlot.standardizedPromise) {
            image = await resolveStandardizedSlotDataUrl(mainSlot);
        }
        const categoriaSeleccionada = document.getElementById("product-category").value;
        const nuevaCategoria = document.getElementById("product-new-category")?.value.trim() || "";
        const categoriaFinal = nuevaCategoria
            ? nuevaCategoria
            : (categoriaSeleccionada === "__nueva__" ? "" : categoriaSeleccionada);
        const customSubValue = document.getElementById("product-custom-subcategory")?.value.trim() || "";
        const subcategoriaFinal = customSubValue || (document.getElementById("product-subcategory")?.value || "");
        const uploadedGallery = [];
        for (const slot of productGallerySlots.slice(1, 4)) {
            if (slot.file || slot.standardizedFile || slot.standardizedPromise) {
                const webpDataUrl = await resolveStandardizedSlotDataUrl(slot);
                if (webpDataUrl) uploadedGallery.push(webpDataUrl);
            } else if (slot.existingName) {
                uploadedGallery.push(slot.existingName);
            }
        }
        const selectedVariants = Array.from(
            document.querySelectorAll("#product-variants-checks input[type='checkbox']:checked")
        ).map(input => input.value);
        const selectedColors = Array.from(
            document.querySelectorAll("#product-colors-checks input[type='checkbox']:checked")
        ).map(input => input.value);
        const personalizable = Boolean(document.getElementById("product-personalizable")?.checked);
        const galeriaSerializada = JSON.stringify(uploadedGallery.slice(0, 3));

        const validated = normalizeProductPayload({
            nombre: document.getElementById("product-name").value,
            categoria: categoriaFinal,
            subcategoria: subcategoriaFinal,
            galeriaJson: galeriaSerializada,
            imagenesAdicionales: galeriaSerializada,
            variantesJson: JSON.stringify(selectedVariants),
            coloresJson: JSON.stringify(selectedColors),
            preciosTallasJson: readProductSizeBlockPricesFromForm(),
            personalizable,
            descripcion: document.getElementById("product-description").value,
            precio: document.getElementById("product-price").value,
            precioAnterior: document.getElementById("product-previous-price")?.value,
            imagen: image,
            activo: existing ? existing.activo === true : true,
            destacado: existing ? isProductFeatured(existing) : false
        }, {
            managedCategories: getAllManagedCategoryNames(),
            allowNewCategory: Boolean(nuevaCategoria)
        });
        if (validated.error) {
            productFormMessage.textContent = validated.error;
            return;
        }
        const product = validated.product;
        if (nuevaCategoria && typeof window.addSubliCategory === "function") {
            window.addSubliCategory(product.categoria);
        }
        if (customSubValue) {
            const currentSubs = getManagedSubcategoriesForCategory(product.categoria);
            if (!currentSubs.some(sub => normalizeText(sub) === normalizeText(customSubValue))) {
                saveManagedSubcategories(product.categoria, [...currentSubs, customSubValue]);
            }
        }

        const recipeBase = document.getElementById("product-base-stock").value;
        const recipeQuantity = Number(document.getElementById("product-base-quantity").value);
        if (recipeBase && (!Number.isFinite(recipeQuantity) || recipeQuantity <= 0)) {
            productFormMessage.textContent = "La cantidad del insumo en la receta debe ser mayor que cero.";
            return;
        }
        const sanitizedRecipe = sanitizeProductRecipe({
            baseId: recipeBase,
            baseQuantity: recipeBase ? recipeQuantity : 0,
            paperQuantity: document.getElementById("product-uses-paper").checked ? 1 : 0
        }, state.inventory);

        let savedProduct = {
            ...product,
            id: existing ? existing.id : `local-prod-${Date.now()}`
        };
        if (state.apiStatus !== "offline") {
            const method = existing ? "PUT" : "POST";
            const path = existing ? `/api/productos/${encodeURIComponent(id)}` : "/api/productos";
            const response = await fetchAdmin(path, {
                method,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(product)
            });
            if (!response.ok) {
                const errorBody = await response.text().catch(() => "");
                console.error(`[SUBLI-INCA Admin] Error ${method} ${path} -> HTTP ${response.status}`, errorBody);
                const detail = errorBody ? `\n${errorBody.slice(0, 220)}` : "";
                const errorMessage = `No se pudo guardar el producto (HTTP ${response.status}).${detail}`;
                window.alert(errorMessage);
                throw new Error(errorMessage);
            }
            savedProduct = await response.json();
            console.log(`[SUBLI-INCA Admin] ${method} ${path} -> HTTP ${response.status}`, savedProduct);
        }

        const savedId = String(savedProduct.id || id);
        const nextProducts = existing
            ? state.products.map(entry => String(entry.id) === String(existing.id) ? { ...entry, ...savedProduct } : entry)
            : [savedProduct, ...state.products];
        state.products = nextProducts;
        persistProductsCache(state.products);

        const recipes = { ...state.productRecipes };
        recipes[savedId] = sanitizedRecipe;
        if (!persistERPData({ productRecipes: recipes })) return;

        if (state.apiStatus !== "offline") {
            await loadProducts();
        } else {
            renderAllViews();
            populateManualOrderProducts();
            populateProductCategoryFilter();
        }
        clearUploadPreview("product");
        closeModal(productModal);
    } catch (error) {
        console.error("No se pudo guardar el producto.", error);
        productFormMessage.textContent = error.message || "Ocurrió un error al guardar el producto.";
    } finally {
        productSubmit.disabled = false;
        productSubmit.textContent = originalSubmitLabel;
    }
}

async function changeProductStatus(product) {
    const nextStatus = product.activo !== true;
    const prevProducts = state.products;
    state.products = state.products.map(entry => String(entry.id) === String(product.id)
        ? { ...entry, activo: nextStatus }
        : entry);
    persistProductsCache(state.products);
    renderProducts();
    renderCatalogDistribution();
    populateManualOrderProducts();

    if (state.apiStatus === "offline") return;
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
        state.products = prevProducts;
        persistProductsCache(state.products);
        renderProducts();
        alert(error.message || "No se pudo cambiar el estado del producto.");
    }
}

async function toggleProductFeatured(product) {
    const nextFeatured = !isProductFeatured(product);
    product.destacado = nextFeatured;
    const featuredMap = readFeaturedProductsMap();
    featuredMap[String(product.id)] = nextFeatured;
    writeFeaturedProductsMap(featuredMap);
    persistProductsCache(state.products);
    renderProducts();

    if (state.apiStatus === "offline") return;
    try {
        const payload = {
            nombre: product.nombre,
            descripcion: product.descripcion || "",
            precio: Number(product.precio || 0),
            precioAnterior: product.precioAnterior != null ? Number(product.precioAnterior) : null,
            imagen: product.imagen || "",
            categoria: product.categoria || "Polos",
            subcategoria: product.subcategoria || "",
            galeriaJson: product.galeriaJson || product.imagenesAdicionales || "[]",
            imagenesAdicionales: product.imagenesAdicionales || product.galeriaJson || "[]",
            variantesJson: product.variantesJson || "[]",
            coloresJson: product.coloresJson || "[]",
            preciosTallasJson: product.preciosTallasJson || "{}",
            personalizable: product.personalizable !== false,
            activo: product.activo === true,
            destacado: nextFeatured
        };
        const response = await fetchAdmin(`/api/productos/${encodeURIComponent(product.id)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });
        if (!response.ok) throw new Error(`No se pudo actualizar destacado (${response.status}).`);
    } catch (error) {
        console.warn("No se pudo sincronizar destacado con el backend; se mantiene el estado local.", error);
    }
}

async function deleteProduct(product, button) {
    if (button && !button.classList.contains("is-confirming")) {
        button.classList.add("is-confirming");
        button.textContent = "¿Confirmar?";
        const existingTimer = deleteProductConfirmTimers.get(button);
        if (existingTimer) window.clearTimeout(existingTimer);
        const timer = window.setTimeout(() => {
            button.classList.remove("is-confirming");
            button.textContent = "Eliminar";
            deleteProductConfirmTimers.delete(button);
        }, 3000);
        deleteProductConfirmTimers.set(button, timer);
        return;
    }
    if (button) {
        const existingTimer = deleteProductConfirmTimers.get(button);
        if (existingTimer) window.clearTimeout(existingTimer);
        deleteProductConfirmTimers.delete(button);
        button.classList.remove("is-confirming");
        button.textContent = "Eliminando...";
        button.disabled = true;
    }
    try {
        if (state.apiStatus !== "offline" && /^\d+$/.test(String(product.id))) {
            const response = await fetchAdmin(`/api/productos/${encodeURIComponent(product.id)}`, { method: "DELETE" });
            if (!response.ok) throw new Error(`No se pudo eliminar el producto (${response.status}).`);
        }
        state.products = state.products.filter(entry => String(entry.id) !== String(product.id));
        persistProductsCache(state.products);
        const featuredMap = readFeaturedProductsMap();
        if (String(product.id) in featuredMap) {
            delete featuredMap[String(product.id)];
            writeFeaturedProductsMap(featuredMap);
        }
        if (state.productRecipes && String(product.id) in state.productRecipes) {
            const nextRecipes = { ...state.productRecipes };
            delete nextRecipes[String(product.id)];
            persistERPData({ productRecipes: nextRecipes });
        }
        if (state.apiStatus !== "offline") {
            await loadProducts();
        } else {
            renderAllViews();
            populateManualOrderProducts();
            populateProductCategoryFilter();
        }
    } catch (error) {
        console.error("No se pudo eliminar el producto.", error);
        if (button) {
            button.disabled = false;
            button.textContent = "Eliminar";
        }
        alert(error.message || "No se pudo eliminar el producto.");
    }
}

function isOrderStockDeducted(order) {
    if (!order) return false;
    if (typeof order.inventoryDeducted === "boolean") return order.inventoryDeducted;
    return order.stockDescontado === true && order.stockRestituido !== true;
}

function areConsumptionsEqual(a = [], b = []) {
    const normalize = list => [...(Array.isArray(list) ? list : [])]
        .filter(line => line && line.inventoryItemId && Number(line.quantity) > 0)
        .map(line => `${String(line.inventoryItemId)}:${Number(Number(line.quantity).toFixed(2))}`)
        .sort();
    const left = normalize(a);
    const right = normalize(b);
    return left.length === right.length && left.every((val, idx) => val === right[idx]);
}

function calculateConsumption(order, inventory = state.inventory) {
    const totals = new Map();
    const items = Array.isArray(order?.items) ? order.items : [];
    const invList = Array.isArray(inventory) ? inventory : [];
    const hasInventory = invList.length > 0;
    items.forEach(item => {
        const recipe = Array.isArray(item?.consumption) && item.consumption.length
            ? item.consumption
            : getItemConsumption(item);
        const qty = Math.max(1, Number(item?.quantity) || 1);
        recipe.forEach(line => {
            const id = String(line?.inventoryItemId || "");
            const perUnit = Math.max(0, Number(line?.quantityPerUnit) || 0);
            if (!id || perUnit <= 0) return;
            if (hasInventory && !invList.some(entry => String(entry.id) === id)) return;
            totals.set(id, Number(((totals.get(id) || 0) + perUnit * qty).toFixed(2)));
        });
    });
    return [...totals.entries()].map(([inventoryItemId, quantity]) => ({ inventoryItemId, quantity }));
}

function deductOrderStock(order, inventory = state.inventory, movements = state.movements) {
    if (!order || isOrderStockDeducted(order)) return { order, inventory, movements };
    const required = calculateConsumption(order);
    for (const line of required) {
        const item = inventory.find(entry => String(entry.id) === String(line.inventoryItemId));
        if (!item) return { error: `No existe el insumo ${line.inventoryItemId} en Inventario.` };
        if (Number(item.stock) < line.quantity) {
            return { error: `Stock insuficiente de "${item.name}". Disponible: ${item.stock}; requerido: ${line.quantity}. Actualiza Inventario antes de continuar.` };
        }
    }
    const nextInventory = inventory.map(item => {
        const line = required.find(entry => String(entry.inventoryItemId) === String(item.id));
        return line ? { ...item, stock: Math.max(0, Number((Number(item.stock) - line.quantity).toFixed(2))) } : item;
    });
    const updatedOrder = {
        ...order,
        inventoryDeducted: true,
        stockDescontado: true,
        stockRestituido: false,
        stockConsumption: required
    };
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
    if (!order || !isOrderStockDeducted(order)) return { order, inventory, movements };
    const restored = Array.isArray(order.stockConsumption) && order.stockConsumption.length
        ? order.stockConsumption
        : calculateConsumption(order);
    const nextInventory = inventory.map(item => {
        const line = restored.find(entry => String(entry.inventoryItemId) === String(item.id));
        return line ? { ...item, stock: Math.max(0, Number((Number(item.stock) + line.quantity).toFixed(2))) } : item;
    });
    const updatedOrder = {
        ...order,
        inventoryDeducted: false,
        stockDescontado: false,
        stockRestituido: true,
        stockConsumption: []
    };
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
        if (!isCancelled(order) || !isOrderStockDeducted(order)) return order;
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
    const isNewDirectSale = !existingOrder && state.orderMode === "sale";
    const productionCostInput = document.getElementById("order-production-cost");
    const productionCost = productionCostInput.value.trim() === ""
        ? (product
            ? Number((getProductUnitProductionCost(product) * quantity).toFixed(2))
            : getEstimatedProductionCost(total))
        : Number(productionCostInput.value);
    const roundedTotal = Number(total.toFixed(2));
    const rawAdvance = isNewDirectSale
        ? roundedTotal
        : Number(document.getElementById("order-advance").value);
    const advance = Number.isFinite(rawAdvance) ? Number(rawAdvance.toFixed(2)) : NaN;
    if (!Number.isFinite(productionCost) || productionCost < 0
        || (!existingOrder && (!Number.isFinite(advance) || advance < 0 || advance > roundedTotal))) {
        message.textContent = "Verifica el costo y el adelanto; el adelanto no puede ser negativo ni superar el precio total.";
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
        inventoryDeducted: isOrderStockDeducted(existingOrder),
        stockDescontado: isOrderStockDeducted(existingOrder),
        stockRestituido: existingOrder?.stockRestituido === true && !isOrderStockDeducted(existingOrder),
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
    const wasDeducted = isOrderStockDeducted(existingOrder);
    const shouldBeDeducted = order.kind === "sale"
        ? status !== "Cancelado"
        : STOCK_DEDUCTING_STATUSES.includes(status);

    if (status === "Cancelado") {
        if (wasDeducted) {
            const result = restoreOrderStock(savedOrder, nextInventory, nextMovements);
            savedOrder = result.order;
            nextInventory = result.inventory;
            nextMovements = result.movements;
        }
    } else if (wasDeducted && shouldBeDeducted) {
        const previousConsumption = Array.isArray(existingOrder?.stockConsumption) && existingOrder.stockConsumption.length
            ? existingOrder.stockConsumption
            : calculateConsumption(existingOrder);
        const nextConsumption = calculateConsumption(savedOrder);
        if (!areConsumptionsEqual(previousConsumption, nextConsumption)) {
            const restoredResult = restoreOrderStock(
                existingOrder,
                nextInventory,
                nextMovements,
                "restitución por edición del pedido"
            );
            const deductedResult = deductOrderStock(
                { ...savedOrder, inventoryDeducted: false, stockDescontado: false, stockRestituido: false, stockConsumption: [] },
                restoredResult.inventory,
                restoredResult.movements
            );
            if (deductedResult.error) {
                message.textContent = deductedResult.error;
                return;
            }
            savedOrder = deductedResult.order;
            nextInventory = deductedResult.inventory;
            nextMovements = deductedResult.movements;
        } else {
            savedOrder = {
                ...savedOrder,
                inventoryDeducted: true,
                stockDescontado: true,
                stockRestituido: false,
                stockConsumption: previousConsumption
            };
        }
    } else if (wasDeducted && !shouldBeDeducted) {
        const restoredResult = restoreOrderStock(
            existingOrder,
            nextInventory,
            nextMovements,
            "restitución por edición del pedido"
        );
        nextInventory = restoredResult.inventory;
        nextMovements = restoredResult.movements;
        savedOrder = {
            ...savedOrder,
            inventoryDeducted: false,
            stockDescontado: false,
            stockRestituido: false,
            stockConsumption: []
        };
    } else if (!wasDeducted && shouldBeDeducted) {
        const deductedResult = deductOrderStock(
            { ...savedOrder, inventoryDeducted: false, stockDescontado: false, stockRestituido: false, stockConsumption: [] },
            nextInventory,
            nextMovements
        );
        if (deductedResult.error) {
            message.textContent = deductedResult.error;
            return;
        }
        savedOrder = deductedResult.order;
        nextInventory = deductedResult.inventory;
        nextMovements = deductedResult.movements;
    } else if (existingOrder && status !== "Cancelado") {
        savedOrder = {
            ...savedOrder,
            inventoryDeducted: false,
            stockDescontado: false,
            stockRestituido: false,
            stockConsumption: []
        };
    }
    const prevInventory = state.inventory;
    const prevMovements = state.movements;
    const nextOrders = existingOrder
        ? state.orders.map(order => order.id === existingOrder.id ? savedOrder : order)
        : [savedOrder, ...state.orders];
    persistERPData({ orders: nextOrders, inventory: nextInventory, movements: nextMovements });
    if (state.apiStatus !== "offline") {
        await Promise.all([
            syncOrderToServer(savedOrder),
            syncInventoryAndNewMovements(prevInventory, nextInventory, prevMovements, nextMovements)
        ]);
    }
    const pendingAfterSave = getReceivable(savedOrder);
    const deliveredWithPendingBalance = status === "Entregado"
        && existingOrder?.status !== "Entregado"
        && pendingAfterSave > 0;
    state.editingOrderId = null;
    clearUploadPreview("orderReference");
    closeModal(orderModal);
    manualOrderForm.reset();
    setActiveView(state.orderMode === "sale" ? "sales" : "orders");
    if (deliveredWithPendingBalance) {
        const persistedOrder = state.orders.find(item => item.code === savedOrder.code) || savedOrder;
        const openFinalPayment = window.confirm(
            `El pedido #${persistedOrder.code} pasó a Entregado con un saldo pendiente de ${formatCurrency(pendingAfterSave)}.\n\n¿Deseas registrar el cobro final ahora?`
        );
        if (openFinalPayment) openPaymentForm(persistedOrder);
    }
}

function updateOrderStatus(orderId, status) {
    if (!ORDER_STATUSES.includes(status)) return;
    const current = state.orders.find(order => order.id === orderId);
    if (!current) return;
    let updated = { ...current, status };
    if (isCancelled(current) && status !== "Cancelado") {
        updated = {
            ...updated,
            inventoryDeducted: false,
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
    } else if (STOCK_DEDUCTING_STATUSES.includes(status) && !isOrderStockDeducted(updated)) {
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
    if (state.apiStatus !== "offline") {
        syncOrderToServer(updated);
        syncInventoryAndNewMovements(prevInventory, nextInventory, prevMovements, nextMovements);
    }
    const pendingBalance = getReceivable(updated);
    if (status === "Entregado" && current.status !== "Entregado" && pendingBalance > 0) {
        const persistedOrder = state.orders.find(item => item.id === orderId || item.code === updated.code) || updated;
        const openFinalPayment = window.confirm(
            `El pedido #${persistedOrder.code} pasó a Entregado con un saldo pendiente de ${formatCurrency(pendingBalance)}.\n\n¿Deseas registrar el cobro final ahora?`
        );
        if (openFinalPayment) openPaymentForm(persistedOrder);
    }
}

function cancelSaleRecord(orderId, { skipConfirm = false } = {}) {
    const current = state.orders.find(order => String(order.id) === String(orderId));
    if (!current || isCancelled(current)) return null;
    const label = current.kind === "sale" ? "venta" : "pedido";
    if (!skipConfirm && typeof window !== "undefined" && typeof window.confirm === "function") {
        const stockNote = isOrderStockDeducted(current)
            ? " Se repondrán automáticamente los insumos descontados al inventario."
            : "";
        const ok = window.confirm(
            `¿Anular ${label} #${current.code} (${formatCurrency(current.total)})?${stockNote} El registro quedará excluido de los cálculos financieros.`
        );
        if (!ok) return null;
    }
    const prevInventory = state.inventory;
    const prevMovements = state.movements;
    const restoredResult = restoreOrderStock({ ...current, status: "Cancelado" }, state.inventory, state.movements);
    const cancelledOrder = { ...restoredResult.order, status: "Cancelado" };
    const nextOrders = state.orders.map(order => String(order.id) === String(orderId) ? cancelledOrder : order);
    persistERPData({
        orders: nextOrders,
        inventory: restoredResult.inventory,
        movements: restoredResult.movements
    });
    if (state.apiStatus !== "offline") {
        syncOrderToServer(cancelledOrder);
        syncInventoryAndNewMovements(prevInventory, restoredResult.inventory, prevMovements, restoredResult.movements);
    }
    return cancelledOrder;
}

function updateManualOrderAmount() {
    const product = state.products.find(item => String(item.id) === document.getElementById("order-product").value);
    const quantity = Math.max(1, Number(document.getElementById("order-quantity").value) || 1);
    const customName = document.getElementById("order-product-custom").value.trim();
    const item = product || { nombre: customName };
    const recipe = product ? getProductRecipe(product) : getDefaultRecipe(item);
    if (product) {
        const totalValue = (Number(product.precio || 0) * quantity).toFixed(2);
        document.getElementById("order-total").value = totalValue;
        if (state.orderMode === "sale" && !state.editingOrderId) {
            document.getElementById("order-advance").value = totalValue;
        }
        const costInput = document.getElementById("order-production-cost");
        if (costInput && (!state.editingOrderId || costInput.value.trim() === "")) {
            const unitCost = getProductUnitProductionCost(product, recipe);
            costInput.value = Number((unitCost * quantity).toFixed(2)).toFixed(2);
        }
    }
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
    const existing = state.inventory.find(item => String(item.id) === String(id));
    const item = {
        id,
        name,
        stock: Math.max(0, Number(stock.toFixed(2))),
        minimum: Math.max(0, Number(minimum.toFixed(2))),
        isDefault: existing?.isDefault === true
    };
    const inventory = existing
        ? state.inventory.map(entry => String(entry.id) === String(id) ? item : entry)
        : [...state.inventory, item];
    if (!persistERPData({ inventory })) return;
    closeModal(inventoryModal);
    populateInventorySelectors();
    if (state.apiStatus !== "offline") {
        await saveInventoryItemToServer(item);
    }
}

function applyOrderPayment(order, rawAmount, method = "Efectivo", createdAt = new Date().toISOString()) {
    if (!order || isCancelled(order)) {
        return { error: "No se puede registrar un abono en un pedido cancelado." };
    }
    const receivable = getReceivable(order);
    const parsedAmount = Number(rawAmount);
    const amount = Number.isFinite(parsedAmount) ? Number(parsedAmount.toFixed(2)) : NaN;
    if (!Number.isFinite(amount) || amount <= 0 || amount > Number((receivable + 0.001).toFixed(3))) {
        return { error: "El abono debe ser mayor que cero y no superar el saldo pendiente." };
    }
    const safeAmount = Number(Math.min(amount, receivable).toFixed(2));
    const payment = {
        amount: safeAmount,
        method: String(method || "Efectivo"),
        createdAt: String(createdAt || new Date().toISOString())
    };
    const existingPayments = Array.isArray(order.payments) ? order.payments : [];
    const recognizedAt = order.recognizedAt
        || (order.kind === "sale" || order.status === "Entregado" || existingPayments.length
            ? getFinancialDate(order).toISOString()
            : payment.createdAt);
    return {
        order: {
            ...order,
            payments: [...existingPayments, payment],
            recognizedAt
        },
        payment
    };
}

function openPaymentForm(order) {
    if (!order || isCancelled(order)) return;
    const receivable = getReceivable(order);
    paymentForm.reset();
    document.getElementById("payment-order-id").value = order.id;
    document.getElementById("payment-balance").textContent = `Saldo pendiente: ${formatCurrency(receivable)}`;
    const amountInput = document.getElementById("payment-amount");
    amountInput.max = String(receivable);
    amountInput.value = receivable > 0 ? receivable.toFixed(2) : "";
    document.getElementById("payment-form-message").textContent = "";
    openModal(paymentModal, "#payment-amount");
}

function submitPayment(event) {
    event.preventDefault();
    const orderId = document.getElementById("payment-order-id").value;
    const amount = Number(document.getElementById("payment-amount").value);
    const method = document.getElementById("payment-method").value;
    const order = state.orders.find(item => item.id === orderId);
    const message = document.getElementById("payment-form-message");
    const result = applyOrderPayment(order, amount, method);
    if (result.error) {
        message.textContent = result.error;
        return;
    }
    const orders = state.orders.map(item => item.id === orderId ? result.order : item);
    persistOrders(orders);
    syncOrderToServer(result.order);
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

function getOrderClientKey(order) {
    return normalizeClientPhoneKey(order?.phone) || normalizeClientNameKey(order?.customer);
}

function isValidPeruvianPhone(phone) {
    const clean = normalizeClientPhoneKey(phone);
    if (!/^9\d{8}$/.test(clean)) return false;
    if (/^(\d)\1{8}$/.test(clean)) return false;
    if (clean === "987654321" || clean === "912345678") return false;
    return true;
}

function openClientEditForm(clientKey, currentName, currentPhone) {
    if (!clientEditModal || !clientEditForm) return;
    clientEditForm.reset();
    document.getElementById("client-edit-key").value = clientKey || "";
    document.getElementById("client-edit-name").value = normalizeClientNameDisplay(currentName);
    document.getElementById("client-edit-phone").value = normalizeClientPhoneKey(currentPhone).slice(0, 9);
    const msg = document.getElementById("client-edit-message");
    if (msg) {
        msg.textContent = "";
        msg.classList.remove("is-error");
    }
    openModal(clientEditModal, "#client-edit-name");
}

async function submitClientEdit(event) {
    event.preventDefault();
    const clientKey = document.getElementById("client-edit-key").value;
    const nameInput = document.getElementById("client-edit-name");
    const phoneInput = document.getElementById("client-edit-phone");
    const msg = document.getElementById("client-edit-message");
    const submitBtn = document.getElementById("client-edit-submit");

    const nextName = normalizeClientNameDisplay(nameInput?.value);
    const nextPhone = normalizeClientPhoneKey(phoneInput?.value).slice(0, 9);
    if (phoneInput) phoneInput.value = nextPhone;

    if (nextName.length < 3) {
        if (msg) {
            msg.textContent = "Ingresa el nombre completo del cliente (mínimo 3 caracteres).";
            msg.classList.add("is-error");
        }
        nameInput?.focus();
        return;
    }
    if (nextPhone && !isValidPeruvianPhone(nextPhone)) {
        if (msg) {
            msg.textContent = "Ingresa un celular válido de 9 dígitos que empiece con 9.";
            msg.classList.add("is-error");
        }
        phoneInput?.focus();
        return;
    }

    const matchedClient = getConsolidatedClients().find(c => c.key === clientKey);
    const targetOrderIds = new Set((matchedClient?.orderIds || []).map(String));
    const updatedOrders = [];
    const nextOrders = state.orders.map(order => {
        const matches = targetOrderIds.size > 0
            ? targetOrderIds.has(String(order.id))
            : getOrderClientKey(order) === clientKey;
        if (!matches) return order;
        const updated = { ...order, customer: nextName, phone: nextPhone };
        updatedOrders.push(updated);
        return updated;
    });

    if (!updatedOrders.length) {
        closeModal(clientEditModal);
        return;
    }

    if (submitBtn) submitBtn.disabled = true;
    if (msg) {
        msg.textContent = "Guardando cambios...";
        msg.classList.remove("is-error");
    }

    persistOrders(nextOrders);
    closeModal(clientEditModal);

    try {
        if (state.apiStatus !== "offline") {
            for (const order of updatedOrders) {
                if (/^\d+$/.test(String(order.id))) {
                    await saveOrderToServer(order).catch(err => {
                        console.warn(`No se pudo sincronizar cliente en pedido #${order.code}:`, err);
                    });
                }
            }
        }
    } finally {
        if (submitBtn) submitBtn.disabled = false;
    }
}

function openDesignForm(existingDesign = null) {
    designForm.reset();
    clearUploadPreview("design");
    populateDesignProductSelect();
    populateDesignCategoriesDatalist();
    document.getElementById("design-form-message").textContent = "";
    const idInput = document.getElementById("design-id");
    const titleEl = document.getElementById("design-modal-title");
    const submitBtn = document.getElementById("design-submit-btn");
    const statusSelect = document.getElementById("design-status");
    const urlInput = document.getElementById("design-image-url");
    if (existingDesign) {
        const d = normalizeDesign(existingDesign);
        if (idInput) idInput.value = d.id;
        if (titleEl) titleEl.textContent = "Editar diseño";
        if (submitBtn) submitBtn.textContent = "Guardar cambios";
        document.getElementById("design-name").value = d.name;
        document.getElementById("design-category").value = d.category;
        if (statusSelect) statusSelect.value = d.status;
        document.getElementById("design-product").value = d.productId || "";
        document.getElementById("design-notes").value = d.notes || "";
        if (urlInput) {
            urlInput.value = d.externalUrl || (isDesignImageAvailable(d) && !d.image.startsWith("data:") ? d.image : "");
        }
        if (isDesignImageAvailable(d)) {
            showExistingUploadPreview("design", d.image, "Arte actual", "Puedes subir otra imagen para reemplazarla");
        } else {
            document.getElementById("design-form-message").textContent = "Este diseño no tiene imagen guardada o se perdió. Sube un archivo para guardarla en la nube.";
        }
    } else {
        if (idInput) idInput.value = "";
        if (titleEl) titleEl.textContent = "Agregar diseño";
        if (submitBtn) submitBtn.textContent = "Guardar diseño";
        if (statusSelect) statusSelect.value = "En revisión";
        if (urlInput) urlInput.value = "";
    }
    openModal(designModal, "#design-name");
}

function openExpenseForm() {
    expenseForm.reset();
    document.getElementById("expense-date").value = getPeruDateKey(new Date());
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
    const submitBtn = document.getElementById("design-submit-btn");
    message.textContent = "";
    const editingId = document.getElementById("design-id")?.value || "";
    const existing = editingId ? state.designs.find(item => String(item.id) === String(editingId)) : null;
    const defaultBtnLabel = existing ? "Guardar cambios" : "Guardar diseño";
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Guardando...";
    }
    try {
        const name = document.getElementById("design-name").value.trim().replace(/\s+/g, " ");
        if (!name) {
            message.textContent = "Ingresa un nombre válido para el diseño.";
            return;
        }
        const category = normalizeDesignCategory(document.getElementById("design-category").value);
        const status = document.getElementById("design-status")?.value || existing?.status || "En revisión";
        const file = document.getElementById("design-image").files[0];
        const rawExternalUrl = document.getElementById("design-image-url")?.value.trim() || "";
        let image = existing && isDesignImageAvailable(existing) ? existing.image : "";
        let externalUrl = rawExternalUrl || existing?.externalUrl || "";
        if (file) {
            if (submitBtn) submitBtn.textContent = "Subiendo imagen...";
            const optimizedFile = await getOptimizedInputFile("design", file);
            image = await uploadDesignImage(optimizedFile, { alreadyOptimized: true });
        } else if (rawExternalUrl) {
            if (isDirectImageUrl(rawExternalUrl) || /res\.cloudinary\.com/i.test(rawExternalUrl)) {
                image = convertGoogleDriveImageUrl(rawExternalUrl);
            } else {
                externalUrl = rawExternalUrl;
            }
        }

        const product = state.products.find(item => String(item.id) === document.getElementById("design-product").value);
        const designPayload = {
            id: existing ? existing.id : undefined,
            name,
            category,
            status,
            productId: product ? String(product.id) : "",
            productName: product?.nombre || "",
            image,
            externalUrl,
            notes: document.getElementById("design-notes").value.trim(),
            createdAt: existing?.createdAt || new Date().toISOString()
        };

        if (submitBtn) submitBtn.textContent = "Guardando...";
        const saved = existing
            ? await updateDesignOnServer(existing.id, designPayload)
            : await createDesignOnServer(designPayload);

        if (existing) {
            state.designs = state.designs.map(item => String(item.id) === String(existing.id) ? saved : item);
        } else {
            state.designs = [saved, ...state.designs];
        }
        renderAllViews();
        clearUploadPreview("design");
        closeModal(designModal);
        designForm.reset();
        showAdminToast(existing ? "Diseño actualizado correctamente." : "Diseño guardado en la nube.", "success", 3000);
    } catch (error) {
        message.textContent = error.message || "No se pudo guardar el diseño.";
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = defaultBtnLabel;
        }
    }
}

async function loadWorkshopConfigFromServer() {
    try {
        const response = await fetchAdmin("/api/configuracion", { cache: "no-store" });
        if (!response.ok) return;
        const remote = await response.json();
        if (!remote || typeof remote !== "object" || Array.isArray(remote)) return;
        const merged = {
            ...state.settings,
            ...remote
        };
        const advisors = normalizeWhatsAppAdvisorsSetting(merged);
        merged.whatsappAdvisors = advisors;
        merged.whatsapp = advisors[0].number;
        merged.whatsappAdvisor1 = advisors[0].number;
        merged.whatsappAdvisor2 = advisors[1].number;
        state.settings = merged;
        try {
            localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(merged));
        } catch (storageError) {
            console.warn("No se pudo actualizar localStorage con la configuración del servidor.", storageError);
        }
        window.SUBLI_WHATSAPP_ADVISORS = advisors;
        window.SUBLI_WHATSAPP_NUMBER = advisors[0].number;
        window.SUBLI_WHATSAPP_URL = `https://wa.me/${advisors[0].number}`;
        renderSettings();
    } catch (error) {
        console.warn("No se pudo cargar /api/configuracion; se mantiene respaldo local.", error);
    }
}

async function syncWorkshopConfigToServer(settings) {
    if (state.apiStatus === "offline") return { synced: false, offline: true };
    try {
        const response = await fetchAdmin("/api/configuracion", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(settings)
        });
        if (!response.ok) {
            throw new Error(`El servidor respondió (${response.status}) al guardar la configuración.`);
        }
        const saved = await response.json();
        return { synced: true, data: saved };
    } catch (error) {
        console.error("No se pudo sincronizar /api/configuracion con el servidor.", error);
        return { synced: false, error };
    }
}

async function saveWhatsAppAdvisors(event) {
    event.preventDefault();
    const name1 = document.getElementById("setting-advisor-1-name").value.trim() || "Asesora 1";
    const phone1 = normalizeSettingsPhone(document.getElementById("setting-advisor-1-phone").value);
    const active1 = Boolean(document.getElementById("setting-advisor-1-active").checked);
    const name2 = document.getElementById("setting-advisor-2-name").value.trim() || "Asesor 2";
    const phone2 = normalizeSettingsPhone(document.getElementById("setting-advisor-2-phone").value);
    const active2 = Boolean(document.getElementById("setting-advisor-2-active").checked);
    const message = document.getElementById("whatsapp-advisors-message");

    if (!phone1 || !phone2) {
        showInlineFormFeedback(message, "Ingresa dos números válidos (9 dígitos o formato 519XXXXXXXX).", "error");
        showAdminToast("Revisa el formato de los teléfonos de WhatsApp.", "error");
        return;
    }

    const whatsappAdvisors = [
        { id: "advisor1", name: name1, number: phone1, activo: active1 },
        { id: "advisor2", name: name2, number: phone2, activo: active2 }
    ];
    const previousSettings = state.settings;
    const nextSettings = {
        ...state.settings,
        whatsapp: phone1,
        whatsappAdvisor1: phone1,
        whatsappAdvisor2: phone2,
        whatsappAdvisors
    };
    try {
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(nextSettings));
        state.settings = nextSettings;
        window.SUBLI_WHATSAPP_ADVISORS = whatsappAdvisors;
        window.SUBLI_WHATSAPP_NUMBER = phone1;
        window.SUBLI_WHATSAPP_URL = `https://wa.me/${phone1}`;
        renderSettings();

        const syncResult = await syncWorkshopConfigToServer(nextSettings);
        const routing = getWhatsAppRoutingStatus(whatsappAdvisors);
        const feedbackTone = !syncResult.synced || routing.tone === "warning" ? "warning" : "success";
        const feedbackText = syncResult.synced
            ? (routing.tone === "warning"
                ? `Guardado en servidor (${routing.label}).`
                : `Asesores guardados en servidor · ${routing.label}.`)
            : `Guardado solo en este navegador (sin conexión al servidor) · ${routing.label}.`;
        showInlineFormFeedback(message, feedbackText, feedbackTone, 3500);
        showAdminToast(feedbackText, feedbackTone, 3500);
    } catch (error) {
        state.settings = previousSettings;
        console.error("No se pudieron guardar los asesores de WhatsApp.", error);
        showInlineFormFeedback(message, "No se pudieron guardar los asesores en este navegador.", "error");
        showAdminToast("No se pudieron guardar los asesores.", "error");
    }
}

async function saveSettings(event) {
    event.preventDefault();
    const message = document.getElementById("settings-form-message");
    const validated = normalizeWorkshopSettings({
        businessName: document.getElementById("setting-business-name").value,
        legalId: document.getElementById("setting-legal-id").value,
        businessAddress: document.getElementById("setting-business-address")?.value || "",
        deliveryEstimate: document.getElementById("setting-delivery-estimate")?.value || "",
        receiptMessage: document.getElementById("setting-receipt-message").value
    }, state.settings);
    if (validated.error) {
        showInlineFormFeedback(message, validated.error, "error");
        showAdminToast(validated.error, "error");
        return;
    }

    const existingAdvisors = normalizeWhatsAppAdvisorsSetting(state.settings);
    const settings = {
        ...validated.settings,
        whatsappAdvisor1: existingAdvisors[0].number,
        whatsappAdvisor2: existingAdvisors[1].number,
        whatsappAdvisors: existingAdvisors
    };
    const previousSettings = state.settings;
    try {
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
        state.settings = settings;
        renderSettings();

        const syncResult = await syncWorkshopConfigToServer(settings);
        const feedbackTone = syncResult.synced ? "success" : "warning";
        const feedbackText = syncResult.synced
            ? "Configuración guardada y sincronizada en el servidor."
            : "Guardado solo en este navegador (sin conexión al servidor).";
        showInlineFormFeedback(message, feedbackText, feedbackTone, 3500);
        showAdminToast(feedbackText, feedbackTone, 3500);
    } catch (error) {
        state.settings = previousSettings;
        console.error("No se pudo guardar la configuración local.", error);
        showInlineFormFeedback(message, "No se pudo guardar la configuración en este navegador.", "error");
        showAdminToast("No se pudo guardar la configuración.", "error");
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
        const username = String(session.username).trim();
        state.activeUser = username;
        if (typeof syncTopbarBrandProfile === "function") syncTopbarBrandProfile(username);
        const ownerProfile = typeof resolveOwnerProfile === "function"
            ? resolveOwnerProfile(username)
            : { displayName: username, settingsRole: "Administrador" };
        document.getElementById("account-session-name").textContent = ownerProfile.displayName || username;
        const initial = (ownerProfile.displayName || username).charAt(0).toUpperCase() || "A";
        const avatarEl = document.getElementById("settings-account-avatar");
        if (avatarEl) avatarEl.textContent = initial;
        const roleEl = document.getElementById("settings-account-role");
        if (roleEl) roleEl.textContent = ownerProfile.settingsRole || "Administrador";
    } catch (error) {
        console.error("No se pudo consultar la cuenta administrativa activa.", error);
        state.activeUser = "";
        if (typeof syncTopbarBrandProfile === "function") syncTopbarBrandProfile("");
        document.getElementById("account-session-name").textContent = "Cuenta en modo local";
        const roleEl = document.getElementById("settings-account-role");
        if (roleEl) roleEl.textContent = "Modo local";
    }
}

function isNumericServerId(id) {
    return /^\d+$/.test(String(id ?? "").trim());
}

async function deleteOrderFromServer(orderId, { silent = false } = {}) {
    if (state.apiStatus === "offline" || !isNumericServerId(orderId)) return false;
    try {
        const response = await fetchAdmin(`/api/pedidos/${encodeURIComponent(orderId)}`, {
            method: "DELETE"
        });
        if (!response.ok && response.status !== 404) {
            throw new Error(`Error ${response.status} al eliminar el pedido en el servidor.`);
        }
        return true;
    } catch (error) {
        console.error(`No se pudo eliminar el pedido ${orderId} del servidor.`, error);
        if (!silent) {
            alert(error.message || "No se pudo eliminar el pedido del servidor.");
        }
        return false;
    }
}

async function deleteCurrentEditingOrder() {
    if (!state.editingOrderId) return;
    const order = state.orders.find(item => String(item.id) === String(state.editingOrderId));
    if (!order) return;

    const codeLabel = order.code
        ? (String(order.code).startsWith("#") ? String(order.code) : `#${order.code}`)
        : `#${order.id}`;
    const hasDeductedStock = isOrderStockDeducted(order);
    const stockNote = hasDeductedStock
        ? "\n• El stock descontado en producción se restituirá automáticamente en Inventario."
        : "";
    const confirmed = window.confirm(
        `¿Eliminar permanentemente el pedido ${codeLabel} (${order.customer || "Cliente"})?\n\n`
        + `• También se eliminará de Ventas, Clientes y los movimientos asociados.${stockNote}\n\n`
        + "Esta acción no se puede deshacer."
    );
    if (!confirmed) return;

    const deleteBtn = document.getElementById("order-delete-btn");
    const message = document.getElementById("order-form-message");
    if (message) message.textContent = "";
    if (deleteBtn) {
        deleteBtn.disabled = true;
        deleteBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Eliminando...';
    }

    try {
        if (isNumericServerId(order.id)) {
            const response = await fetchAdmin(`/api/pedidos/${encodeURIComponent(order.id)}`, {
                method: "DELETE"
            });
            if (!response.ok && response.status !== 404) {
                let serverMsg = "";
                try {
                    const errBody = await response.json();
                    serverMsg = errBody?.message || "";
                } catch {
                    // Sin cuerpo JSON
                }
                throw new Error(serverMsg || `No se pudo eliminar el pedido en el servidor (${response.status}).`);
            }
        }

        let nextInventory = state.inventory;
        let changedInventory = [];
        if (hasDeductedStock) {
            const restoredLines = Array.isArray(order.stockConsumption) && order.stockConsumption.length
                ? order.stockConsumption
                : calculateConsumption(order);
            nextInventory = state.inventory.map(item => {
                const line = restoredLines.find(entry => String(entry.inventoryItemId) === String(item.id));
                if (!line) return item;
                const updatedItem = { ...item, stock: Math.max(0, Number((Number(item.stock) + line.quantity).toFixed(2))) };
                changedInventory.push(updatedItem);
                return updatedItem;
            });
        }

        const nextOrders = state.orders.filter(item => String(item.id) !== String(order.id));
        const nextMovements = state.movements.filter(mov =>
            String(mov.orderId) !== String(order.id)
            && (!order.code || String(mov.orderCode) !== String(order.code))
        );

        persistERPData({
            orders: nextOrders,
            inventory: nextInventory,
            movements: nextMovements
        });

        try {
            const rawLegacySales = localStorage.getItem(SALES_STORAGE_KEY);
            if (rawLegacySales) {
                const parsed = JSON.parse(rawLegacySales);
                const list = Array.isArray(parsed) ? parsed : parsed?.sales;
                if (Array.isArray(list)) {
                    const filtered = list.filter(sale => {
                        const linked = sale?.order || sale?.pedido || {};
                        const sId = String(sale?.orderId ?? linked?.id ?? "");
                        const sCode = String(sale?.orderCode ?? sale?.codigo ?? linked?.code ?? linked?.codigo ?? "");
                        return sId !== String(order.id) && (!order.code || sCode !== String(order.code));
                    });
                    localStorage.setItem(SALES_STORAGE_KEY, JSON.stringify(Array.isArray(parsed) ? filtered : { ...parsed, sales: filtered }));
                }
            }
        } catch {
            // Ignora errores de caché heredada de ventas
        }

        if (changedInventory.length && state.apiStatus !== "offline") {
            await syncInventoryItemsToServer(changedInventory, { silent: true });
        }
        if (state.apiStatus !== "offline") {
            await Promise.all([loadOrders(), loadMovements()]);
            renderAllViews();
        }

        state.editingOrderId = null;
        closeModal(orderModal);
        showAdminToast(
            hasDeductedStock
                ? `Pedido ${codeLabel} eliminado y stock restituido.`
                : `Pedido ${codeLabel} eliminado correctamente.`,
            "success",
            3500
        );
    } catch (error) {
        console.error("Error al eliminar pedido:", error);
        if (message) message.textContent = error.message || "No se pudo eliminar el pedido.";
        showAdminToast(error.message || "No se pudo eliminar el pedido.", "error", 4000);
    } finally {
        if (deleteBtn) {
            deleteBtn.disabled = false;
            deleteBtn.innerHTML = '<i class="fa-regular fa-trash-can" aria-hidden="true"></i> Eliminar pedido';
        }
    }
}

function exportBackup() {
    const message = document.getElementById("backup-message");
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
    const file = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = `subli-inca-backup-${getPeruDateKey(new Date())}.json`;
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    if (message) {
        message.textContent = `Copia descargada (${state.orders.length} pedidos/ventas, ${state.inventory.length} insumos).`;
    }
    if (typeof showAdminToast === "function") {
        showAdminToast("Copia de seguridad descargada.");
    }
}

async function restoreBackup(event) {
    const file = event.target.files?.[0];
    const message = document.getElementById("backup-message");
    if (!file) return;
    message.textContent = "";
    try {
        const backup = JSON.parse(await file.text());
        const validatedBackup = validateBackupPayload(backup);
        if (validatedBackup.error) throw new Error(validatedBackup.error);
        const { settings } = validatedBackup;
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
                syncExpensesBatchToServer(state.expenses, { silent: true }),
                syncWorkshopConfigToServer(state.settings),
                (async () => {
                    if (Array.isArray(backup.designs) && backup.designs.length) {
                        for (const design of backup.designs.map(normalizeDesign).filter(Boolean)) {
                            try {
                                await createDesignOnServer(design);
                            } catch {
                                // Ignora duplicados o errores individuales al restaurar respaldo
                            }
                        }
                        await loadDesigns();
                    }
                })()
            ]);
            message.textContent = "Respaldo restaurado correctamente.";
            if (typeof showAdminToast === "function") {
                showAdminToast("Respaldo restaurado correctamente.");
            }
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
        if (typeof showAdminToast === "function") {
            showAdminToast(error.message || "No se pudo restaurar el respaldo.");
        }
    } finally {
        event.target.value = "";
    }
}

async function clearTestData() {
    const message = document.getElementById("backup-message");

    if (state.apiStatus !== "offline" && !reclamacionesState.loaded) {
        await loadReclamaciones({ silent: true });
    }

    const totalOrders = state.orders.length;
    const totalMovements = state.movements.length;
    const totalReclamaciones = reclamacionesState.items.length;
    let hasLegacySales = false;
    try {
        const rawSales = localStorage.getItem(SALES_STORAGE_KEY);
        if (rawSales && rawSales.trim() && rawSales.trim() !== "[]" && rawSales.trim() !== "{}") {
            hasLegacySales = true;
        }
    } catch {
        hasLegacySales = false;
    }

    if (!totalOrders && !totalMovements && !totalReclamaciones && !hasLegacySales) {
        const infoText = "No hay pedidos, ventas, movimientos ni reclamaciones para limpiar.";
        if (message) message.textContent = infoText;
        alert(infoText);
        return;
    }

    const totalClients = typeof getConsolidatedClients === "function" ? getConsolidatedClients().length : 0;
    const firstConfirm = window.confirm(
        `Se eliminarán TODOS los registros operativos actuales (${totalOrders} pedidos/ventas, ${totalClients} clientes derivados, ${totalMovements} movimientos y ${totalReclamaciones} reclamaciones) del navegador y del servidor.\n\nTus productos, diseños, configuración del taller e insumos del inventario NO se borrarán.\n\n¿Deseas continuar?`
    );
    if (!firstConfirm) return;

    const secondConfirm = window.confirm(
        "Confirmación final: esta acción eliminará permanentemente pedidos, ventas, clientes, movimientos y reclamaciones tanto en este navegador como en la base de datos. ¿Confirmas dejar el ERP en limpio?"
    );
    if (!secondConfirm) return;

    const ordersToDelete = [...state.orders];
    const movementsToDelete = [...state.movements];
    const serverErrors = [];

    if (state.apiStatus !== "offline") {
        // 1. Eliminar pedidos en el servidor (lote con respaldo por ID)
        try {
            const resPedidos = await fetchAdmin("/api/pedidos", { method: "DELETE" });
            if (!resPedidos.ok && resPedidos.status !== 204) {
                const serverOrders = ordersToDelete.filter(order => isNumericServerId(order.id));
                if (serverOrders.length) {
                    const results = await Promise.all(
                        serverOrders.map(order => deleteOrderFromServer(order.id, { silent: true }))
                    );
                    if (results.some(ok => !ok)) {
                        serverErrors.push("algunos pedidos");
                    }
                } else {
                    serverErrors.push("pedidos");
                }
            }
        } catch {
            serverErrors.push("pedidos");
        }

        // 2. Eliminar movimientos de inventario en el servidor (lote con respaldo por ID)
        try {
            const resMovs = await fetchAdmin("/api/movimientos", { method: "DELETE" });
            if (!resMovs.ok && resMovs.status !== 204) {
                if (movementsToDelete.length) {
                    const results = await Promise.all(
                        movementsToDelete.map(mov =>
                            fetchAdmin(`/api/movimientos/${encodeURIComponent(mov.id)}`, { method: "DELETE" })
                                .then(r => r.ok || r.status === 404)
                                .catch(() => false)
                        )
                    );
                    if (results.some(ok => !ok)) {
                        serverErrors.push("algunos movimientos");
                    }
                }
            }
        } catch {
            serverErrors.push("movimientos");
        }

        // 3. Eliminar reclamaciones en el servidor
        try {
            const resRecs = await fetchAdmin("/api/reclamaciones", { method: "DELETE" });
            if (!resRecs.ok && resRecs.status !== 204) {
                serverErrors.push("reclamaciones");
            }
        } catch {
            serverErrors.push("reclamaciones");
        }
    }

    // Limpiar almacenamiento local sin tocar productos, diseños, configuración ni insumos del inventario
    try {
        localStorage.removeItem(SALES_STORAGE_KEY);
        localStorage.setItem(ORDER_STORAGE_KEY, "[]");
    } catch (storageErr) {
        console.warn("No se pudo limpiar la caché heredada de ventas/pedidos.", storageErr);
    }

    persistERPData({
        orders: [],
        movements: []
    });

    reclamacionesState.items = [];
    reclamacionesState.loaded = true;
    updateReclamacionesBadge();
    if (state.view === "reclamaciones") {
        renderReclamacionesList();
    }

    const summary = state.apiStatus === "offline"
        ? `Se limpiaron ${totalOrders} pedidos/ventas, ${totalMovements} movimientos y ${totalReclamaciones} reclamaciones solo en este navegador (sin conexión al servidor). Productos e insumos intactos.`
        : serverErrors.length
            ? `Limpieza local completada (${totalOrders} pedidos/ventas, ${totalMovements} movimientos, ${totalReclamaciones} reclamaciones), pero hubo error en el servidor con: ${serverErrors.join(", ")}.`
            : `ERP limpio: se eliminaron ${totalOrders} pedidos/ventas, ${totalClients} clientes, ${totalMovements} movimientos y ${totalReclamaciones} reclamaciones (navegador y base de datos). Productos e insumos intactos.`;

    if (message) message.textContent = summary;
    if (typeof showAdminToast === "function") {
        showAdminToast(summary, serverErrors.length ? "error" : "success");
    }
}

function setSearch(value) {
    state.search = value.trim();
    renderActiveView();
}

let adminSidebarScrollY = 0;
let adminSidebarScrollLocked = false;

function lockAdminBodyScroll() {
    if (adminSidebarScrollLocked) return;
    adminSidebarScrollY = window.scrollY || window.pageYOffset || 0;
    document.documentElement.classList.add("sidebar-open");
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    if (typeof window.matchMedia === "function" && window.matchMedia("(max-width: 768px)").matches) {
        document.body.style.position = "fixed";
        document.body.style.top = `-${adminSidebarScrollY}px`;
        document.body.style.left = "0";
        document.body.style.right = "0";
        document.body.style.width = "100%";
    }
    adminSidebarScrollLocked = true;
}

function unlockAdminBodyScroll() {
    if (!adminSidebarScrollLocked) return;
    const savedY = adminSidebarScrollY;
    document.documentElement.classList.remove("sidebar-open");
    document.documentElement.style.overflow = "";
    document.body.style.overflow = "";
    document.body.style.position = "";
    document.body.style.top = "";
    document.body.style.left = "";
    document.body.style.right = "";
    document.body.style.width = "";
    adminSidebarScrollLocked = false;
    const prevBehavior = document.documentElement.style.scrollBehavior;
    document.documentElement.style.scrollBehavior = "auto";
    window.scrollTo(0, savedY);
    document.documentElement.style.scrollBehavior = prevBehavior;
}

function toggleMobileNavigation(open) {
    document.body.classList.toggle("sidebar-open", open);
    document.getElementById("mobile-menu-button").setAttribute("aria-expanded", String(open));
    if (open) {
        lockAdminBodyScroll();
    } else {
        unlockAdminBodyScroll();
    }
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
        } else if (actionName === "cancel-sale") {
            cancelSaleRecord(id);
        } else if (actionName === "delete-design") {
            deleteDesign(id);
        } else if (actionName === "view-design") {
            openDesignPreview(state.designs.find(item => String(item.id) === String(id)));
        } else if (actionName === "edit-design") {
            const target = state.designs.find(item => String(item.id) === String(id));
            if (target) {
                if (designPreviewModal?.classList.contains("is-open")) closeModal(designPreviewModal);
                openDesignForm(target);
            }
        } else if (actionName === "download-design") {
            const target = state.designs.find(item => String(item.id) === String(id));
            if (target && isDesignImageAvailable(target)) {
                const safeName = target.name.replace(/[^a-zA-Z0-9_-]+/g, "_") || "arte";
                const extMatch = /^data:image\/([a-z0-9+.-]+);/i.exec(target.image) || /\.([a-z0-9]{3,4})(?:[?#]|$)/i.exec(target.image);
                const ext = extMatch ? (extMatch[1].toLowerCase() === "jpeg" ? "jpg" : extMatch[1].split("+")[0].toLowerCase()) : "png";
                downloadReferenceImage(target.image, `diseno-${safeName}.${ext}`);
            }
        } else if (actionName === "use-design") {
            const design = state.designs.find(item => String(item.id) === String(id));
            if (design) {
                closeModal(designPreviewModal);
                openManualOrderForm("order", design);
            }
        } else if (actionName === "export-backup") exportBackup();
        else if (actionName === "export-report") exportReportExcel();
        else if (actionName === "export-clients") exportClientsExcel();
        else if (actionName === "new-order-client") {
            openManualOrderForm("order", null, null, {
                name: action.dataset.customer || "",
                phone: action.dataset.phone || ""
            });
        } else if (actionName === "edit-client") {
            openClientEditForm(
                action.dataset.clientKey || "",
                action.dataset.customer || "",
                action.dataset.phone || ""
            );
        }
        else if (actionName === "import-backup") document.getElementById("backup-file").click();
        else if (actionName === "clear-test-data") clearTestData();
        else if (actionName === "edit-product") {
            const product = state.products.find(item => String(item.id) === id);
            if (product) openProductForm(product);
        } else if (actionName === "manage-subcategories") {
            const modalCategory = productModal?.classList.contains("is-open")
                ? (document.getElementById("product-category")?.value || "")
                : (state.productCategory !== "Todos" ? state.productCategory : "");
            openSubcategoriesManager(modalCategory);
        } else if (actionName === "toggle-product") {
            const product = state.products.find(item => String(item.id) === id);
            if (product) changeProductStatus(product);
        } else if (actionName === "toggle-featured") {
            const product = state.products.find(item => String(item.id) === id);
            if (product) toggleProductFeatured(product);
        } else if (actionName === "delete-product") {
            const product = state.products.find(item => String(item.id) === id);
            if (product) deleteProduct(product, action);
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
    if (event.target === clientEditModal) closeModal(clientEditModal);
    if (event.target === subcategoriesModal) closeModal(subcategoriesModal);
});

document.getElementById("subcat-manager-category")?.addEventListener("change", event => {
    resetCategoryDeleteConfirmation();
    const renameForm = document.getElementById("subcat-rename-cat-form");
    if (renameForm) renameForm.hidden = true;
    setSubcatManagerMessage("");
    renderSubcategoriesManagerList(event.currentTarget.value);
});

document.getElementById("subcat-toggle-new-cat-btn")?.addEventListener("click", () => {
    const form = document.getElementById("subcat-new-cat-form");
    const renameForm = document.getElementById("subcat-rename-cat-form");
    const input = document.getElementById("subcat-new-cat-input");
    if (!form) return;
    if (renameForm) renameForm.hidden = true;
    form.hidden = !form.hidden;
    if (!form.hidden && input) {
        input.value = "";
        input.focus();
    }
});

document.getElementById("subcat-cancel-new-cat-btn")?.addEventListener("click", () => {
    const form = document.getElementById("subcat-new-cat-form");
    if (form) form.hidden = true;
});

document.getElementById("subcat-new-cat-form")?.addEventListener("submit", event => {
    event.preventDefault();
    const input = document.getElementById("subcat-new-cat-input");
    const form = document.getElementById("subcat-new-cat-form");
    const rawName = (input?.value || "").trim();
    if (!rawName) {
        setSubcatManagerMessage("Escribe el nombre de la nueva categoría.", true);
        input?.focus();
        return;
    }
    const res = typeof window.addSubliCategory === "function"
        ? window.addSubliCategory(rawName)
        : { ok: false, reason: "No se pudo guardar la categoría." };
    if (!res.ok) {
        setSubcatManagerMessage(res.reason || "No se pudo crear la categoría.", true);
        input?.focus();
        return;
    }
    if (form) form.hidden = true;
    if (input) input.value = "";
    const selected = populateSubcatManagerCategories(res.name);
    renderSubcategoriesManagerList(selected);
    refreshTaxonomyViewsAfterChange();
    setSubcatManagerMessage(`Categoría "${res.name}" creada y seleccionada.`);
});

document.getElementById("subcat-rename-cat-btn")?.addEventListener("click", () => {
    const catSelect = document.getElementById("subcat-manager-category");
    const renameForm = document.getElementById("subcat-rename-cat-form");
    const newCatForm = document.getElementById("subcat-new-cat-form");
    const renameInput = document.getElementById("subcat-rename-cat-input");
    if (!catSelect?.value || !renameForm || !renameInput) return;
    if (newCatForm) newCatForm.hidden = true;
    renameForm.hidden = !renameForm.hidden;
    if (!renameForm.hidden) {
        renameInput.value = catSelect.value;
        renameInput.focus();
        renameInput.select();
    }
});

document.getElementById("subcat-cancel-rename-cat-btn")?.addEventListener("click", () => {
    const renameForm = document.getElementById("subcat-rename-cat-form");
    if (renameForm) renameForm.hidden = true;
});

document.getElementById("subcat-rename-cat-form")?.addEventListener("submit", async event => {
    event.preventDefault();
    const catSelect = document.getElementById("subcat-manager-category");
    const renameForm = document.getElementById("subcat-rename-cat-form");
    const renameInput = document.getElementById("subcat-rename-cat-input");
    const oldName = catSelect?.value || "";
    const newName = (renameInput?.value || "").trim();
    if (!oldName || !newName) {
        setSubcatManagerMessage("Ingresa el nuevo nombre para la categoría.", true);
        renameInput?.focus();
        return;
    }
    if (normalizeText(oldName) === normalizeText(newName) && oldName === newName) {
        if (renameForm) renameForm.hidden = true;
        return;
    }
    const res = typeof window.renameSubliCategory === "function"
        ? window.renameSubliCategory(oldName, newName)
        : { ok: false, reason: "No se pudo renombrar la categoría." };
    if (!res.ok) {
        setSubcatManagerMessage(res.reason || "No se pudo renombrar la categoría.", true);
        renameInput?.focus();
        return;
    }
    if (renameForm) renameForm.hidden = true;
    const count = await syncProductsCategoryRename(oldName, res.name);
    const selected = populateSubcatManagerCategories(res.name);
    renderSubcategoriesManagerList(selected);
    const productCatSelect = document.getElementById("product-category");
    const preferredProdCat = productCatSelect && normalizeText(productCatSelect.value) === normalizeText(oldName)
        ? res.name
        : null;
    refreshTaxonomyViewsAfterChange(preferredProdCat);
    setSubcatManagerMessage(
        count
            ? `Categoría renombrada a "${res.name}" (${count} ${count === 1 ? "producto actualizado" : "productos actualizados"}).`
            : `Categoría renombrada a "${res.name}".`
    );
});

let deleteCatConfirmTimer = null;
document.getElementById("subcat-delete-cat-btn")?.addEventListener("click", event => {
    const delBtn = event.currentTarget;
    const catSelect = document.getElementById("subcat-manager-category");
    const categoryName = catSelect?.value || "";
    if (!categoryName) return;

    const catKey = normalizeText(categoryName);
    const assignedCount = state.products.filter(product => normalizeText(product?.categoria || "") === catKey).length;
    if (assignedCount > 0) {
        resetCategoryDeleteConfirmation();
        setSubcatManagerMessage(
            `No se puede eliminar "${categoryName}" porque tiene ${assignedCount} ${assignedCount === 1 ? "producto asignado" : "productos asignados"}. Reasígnalos o elimínalos primero.`,
            true
        );
        return;
    }

    if (delBtn.dataset.confirming !== "true") {
        delBtn.dataset.confirming = "true";
        delBtn.classList.add("is-confirming");
        delBtn.textContent = "¿Confirmar?";
        if (deleteCatConfirmTimer) window.clearTimeout(deleteCatConfirmTimer);
        deleteCatConfirmTimer = window.setTimeout(resetCategoryDeleteConfirmation, 3200);
        return;
    }

    if (deleteCatConfirmTimer) window.clearTimeout(deleteCatConfirmTimer);
    if (typeof window.deleteSubliCategory === "function") {
        window.deleteSubliCategory(categoryName);
    }
    if (normalizeText(state.productCategory) === catKey) {
        state.productCategory = "Todos";
        renderProducts();
    }
    const selected = populateSubcatManagerCategories();
    renderSubcategoriesManagerList(selected);
    const productCatSelect = document.getElementById("product-category");
    const preferredProdCat = productCatSelect && normalizeText(productCatSelect.value) === catKey ? "" : null;
    refreshTaxonomyViewsAfterChange(preferredProdCat);
    setSubcatManagerMessage(`Categoría "${categoryName}" eliminada.`);
});
document.getElementById("subcat-manager-add-form")?.addEventListener("submit", event => {
    event.preventDefault();
    const catSelect = document.getElementById("subcat-manager-category");
    const newInput = document.getElementById("subcat-manager-new");
    const categoryName = catSelect?.value || "";
    const newSub = (newInput?.value || "").trim();
    if (!categoryName) return;
    if (!newSub) {
        setSubcatManagerMessage("Escribe el nombre de la nueva subcategoría.", true);
        newInput?.focus();
        return;
    }
    const currentList = getManagedSubcategoriesForCategory(categoryName);
    if (currentList.some(item => normalizeText(item) === normalizeText(newSub))) {
        setSubcatManagerMessage(`"${newSub}" ya existe en ${categoryName}.`, true);
        newInput?.focus();
        return;
    }
    saveManagedSubcategories(categoryName, [...currentList, newSub]);
    if (newInput) newInput.value = "";
    setSubcatManagerMessage(`Subcategoría "${newSub}" añadida a ${categoryName}.`);
    renderSubcategoriesManagerList(categoryName);
    newInput?.focus();
});

clientEditForm?.addEventListener("submit", submitClientEdit);
document.getElementById("client-edit-phone")?.addEventListener("input", event => {
    const input = event.currentTarget;
    const digits = input.value.replace(/\D/g, "").slice(0, 9);
    if (input.value !== digits) input.value = digits;
});

document.getElementById("reference-modal-download")?.addEventListener("click", event => {
    const { refImg, filename } = event.currentTarget.dataset;
    if (refImg) downloadReferenceImage(refImg, filename || "diseno-referencia.png");
});

const notificationButton = document.getElementById("notification-button");
const notificationPopover = document.getElementById("notification-popover");
const notificationPopoverList = document.getElementById("notification-popover-list");
const notificationPopoverFooter = document.getElementById("notification-popover-footer");
const notificationActiveOrdersCount = document.getElementById("notification-active-orders-count");

function resolveOwnerProfile(rawUsername) {
    const clean = String(rawUsername || "").trim();
    const key = clean.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    if (!key || key === "admin" || key === "administrador") {
        return {
            displayName: "equipo SUBLI-INCA",
            greeting: "¡Hola, equipo SUBLI-INCA!",
            roleLabel: "Dueños · Sesión activa",
            settingsRole: "Administrador"
        };
    }
    if (key === "vanessa") {
        return {
            displayName: "Vanessa",
            greeting: "¡Hola, Vanessa!",
            roleLabel: "Vanessa · Dueña",
            settingsRole: "Dueña · Administradora"
        };
    }
    if (key === "joaquin") {
        return {
            displayName: "Joaquín",
            greeting: "¡Hola, Joaquín!",
            roleLabel: "Joaquín · Dueño",
            settingsRole: "Dueño · Administrador"
        };
    }
    const formatted = clean.charAt(0).toUpperCase() + clean.slice(1);
    return {
        displayName: formatted,
        greeting: `¡Hola, ${formatted}!`,
        roleLabel: `${formatted} · Administrador`,
        settingsRole: "Administrador"
    };
}

function syncTopbarBrandProfile(username = state.activeUser) {
    const rawBusinessName = String(state.settings?.businessName || "").trim();
    const displayName = !rawBusinessName || rawBusinessName.toUpperCase() === "SUBLI-INCA"
        ? "Taller SUBLI-INCA"
        : rawBusinessName;
    const profile = resolveOwnerProfile(username);
    const nameEl = document.getElementById("active-admin-name");
    if (nameEl) nameEl.textContent = displayName;
    const roleEl = document.getElementById("active-admin-role");
    if (roleEl) roleEl.textContent = profile.roleLabel;
    const dashboardTitleEl = document.getElementById("dashboard-title");
    if (dashboardTitleEl) dashboardTitleEl.textContent = profile.greeting;
}

function setNotificationPopoverOpen(open) {
    if (!notificationButton || !notificationPopover) return;
    if (open) {
        if (typeof setProfileDropdownOpen === "function") setProfileDropdownOpen(false);
        renderNotificationPopover();
    }
    notificationPopover.hidden = !open;
    notificationButton.setAttribute("aria-expanded", String(open));
}

function renderNotificationPopover() {
    if (!notificationPopoverList) return;
    const activeStatuses = ["Pendiente", "Diseño", "Producción", "Terminado"];
    const activeOrders = (Array.isArray(state.orders) ? state.orders : [])
        .filter(order => order && activeStatuses.includes(order.status))
        .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    const lowStockItems = [...getCriticalStockItems()]
        .sort((a, b) => Number(a.stock || 0) - Number(b.stock || 0));

    if (notificationActiveOrdersCount) {
        notificationActiveOrdersCount.textContent = `${activeOrders.length} ${activeOrders.length === 1 ? "activo" : "activos"}`;
    }

    const alerts = [];

    // Prioridad 1: insumos con stock bajo o agotado
    lowStockItems.forEach(item => {
        const isOut = Number(item.stock || 0) <= 0;
        alerts.push({
            type: "stock",
            icon: "fa-solid fa-triangle-exclamation",
            title: item.name || "Insumo con stock bajo",
            subtitle: isOut
                ? `Agotado · mínimo ${item.minimum} u.`
                : `Quedan ${item.stock} u. · mínimo ${item.minimum} u.`,
            tag: isOut ? "Agotado" : "Stock bajo",
            targetView: "inventory"
        });
    });

    // Prioridad 2: pedidos activos más recientes
    activeOrders.forEach(order => {
        const isReady = order.status === "Terminado";
        alerts.push({
            type: isReady ? "ready" : "order",
            icon: isReady ? "fa-solid fa-circle-check" : "fa-solid fa-receipt",
            title: `#${order.code} · ${order.customer || "Cliente"}`,
            subtitle: `${formatCurrency(order.total)} · ${isReady ? "Listo para entregar" : "En flujo de taller"}`,
            tag: order.status,
            targetView: "orders"
        });
    });

    notificationPopoverList.replaceChildren();
    if (!alerts.length) {
        const empty = document.createElement("div");
        empty.className = "notification-alert-empty";
        empty.innerHTML = `<i class="fa-regular fa-circle-check" aria-hidden="true"></i>Todo al día en pedidos e inventario.`;
        notificationPopoverList.appendChild(empty);
    } else {
        alerts.forEach(alert => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "notification-alert-item";

            const iconWrap = document.createElement("span");
            iconWrap.className = `notification-alert-icon is-${alert.type}`;
            iconWrap.setAttribute("aria-hidden", "true");
            const icon = document.createElement("i");
            icon.className = alert.icon;
            iconWrap.appendChild(icon);

            const body = document.createElement("span");
            body.className = "notification-alert-body";
            const title = document.createElement("strong");
            title.textContent = alert.title;
            const subtitle = document.createElement("small");
            subtitle.textContent = alert.subtitle;
            body.append(title, subtitle);

            const tag = document.createElement("span");
            tag.className = `notification-alert-tag${alert.type === "stock" ? " is-stock" : alert.type === "ready" ? " is-ready" : ""}`;
            tag.textContent = alert.tag;

            button.append(iconWrap, body, tag);
            button.addEventListener("click", () => {
                setNotificationPopoverOpen(false);
                setActiveView(alert.targetView);
            });
            notificationPopoverList.appendChild(button);
        });
    }

    if (notificationPopoverFooter) {
        notificationPopoverFooter.replaceChildren();
        const createFooterBtn = (label, targetView, extraClass = "") => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = `notification-footer-btn${extraClass ? ` ${extraClass}` : ""}`;
            btn.textContent = label;
            btn.addEventListener("click", () => {
                setNotificationPopoverOpen(false);
                setActiveView(targetView);
            });
            return btn;
        };

        if (lowStockItems.length > 0) {
            const lowLabel = lowStockItems.length === 1 ? "1 bajo" : `${lowStockItems.length} bajos`;
            notificationPopoverFooter.append(
                createFooterBtn("Ver pedidos →", "orders"),
                createFooterBtn(`Ir a inventario (${lowLabel}) →`, "inventory", "is-warning")
            );
        } else if (activeOrders.length > 0) {
            notificationPopoverFooter.append(
                createFooterBtn("Ver todos los pedidos →", "orders")
            );
        } else {
            notificationPopoverFooter.append(
                createFooterBtn("Ir a Pedidos →", "orders")
            );
        }
    }
}

if (notificationButton && notificationPopover) {
    notificationButton.addEventListener("click", event => {
        event.stopPropagation();
        setNotificationPopoverOpen(notificationPopover.hidden);
    });
}
syncTopbarBrandProfile();
document.getElementById("settings-logout").addEventListener("click", () => document.getElementById("btn-cerrar-sesion").click());
document.getElementById("mobile-menu-button").addEventListener("click", () => {
    toggleMobileNavigation(!document.body.classList.contains("sidebar-open"));
});
const sidebarBackdropEl = document.getElementById("sidebar-backdrop");
sidebarBackdropEl?.addEventListener("click", closeMobileNavigation);
sidebarBackdropEl?.addEventListener("touchmove", event => {
    event.preventDefault();
}, { passive: false });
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
function searchAdminCatalog(rawQuery, {
    orders = state.orders,
    clients = getConsolidatedClients(orders),
    products = state.products
} = {}) {
    const q = normalizeText(rawQuery);
    if (!q) return { orders: [], clients: [], products: [] };
    const matchedOrders = (Array.isArray(orders) ? orders : [])
        .filter(order => order && normalizeText(orderSearchValues(order).join(" ")).includes(q))
        .slice(0, 4);
    const matchedClients = (Array.isArray(clients) ? clients : [])
        .filter(client => client && normalizeText(`${client.name || ""} ${client.phone || ""}`).includes(q))
        .slice(0, 4);
    const matchedProducts = (Array.isArray(products) ? products : [])
        .filter(product => product && normalizeText(`${product.nombre || ""} ${product.categoria || ""} ${product.subcategoria || ""}`).includes(q))
        .slice(0, 4);
    return { orders: matchedOrders, clients: matchedClients, products: matchedProducts };
}

function renderGlobalSearchResults(queryValue) {
    const panel = document.getElementById("global-search-results");
    if (!panel) return;
    const q = String(queryValue || "").trim();
    if (!q) {
        panel.hidden = true;
        panel.replaceChildren();
        return;
    }
    const results = searchAdminCatalog(q);
    const total = results.orders.length + results.clients.length + results.products.length;
    panel.replaceChildren();
    if (!total) {
        const empty = document.createElement("div");
        empty.className = "global-search-empty";
        empty.textContent = "Sin coincidencias en pedidos, clientes o productos.";
        panel.appendChild(empty);
        panel.hidden = false;
        return;
    }

    const appendGroup = (heading, items, onPick, renderMeta) => {
        if (!items.length) return;
        const group = document.createElement("div");
        group.className = "global-search-group";
        const label = document.createElement("span");
        label.className = "global-search-group-label";
        label.textContent = heading;
        group.appendChild(label);
        items.forEach(item => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "global-search-item";
            const { title, meta } = renderMeta(item);
            const strong = document.createElement("strong");
            strong.textContent = title;
            const small = document.createElement("small");
            small.textContent = meta;
            btn.append(strong, small);
            btn.addEventListener("click", () => {
                onPick(item);
                if (globalSearch) globalSearch.value = "";
                syncGlobalSearchClearButton();
                panel.hidden = true;
                panel.replaceChildren();
            });
            group.appendChild(btn);
        });
        panel.appendChild(group);
    };

    appendGroup("Pedidos", results.orders, order => {
        state.orderStatus = "all";
        setSearch(order.code);
        setActiveView("orders");
    }, order => ({
        title: `#${order.code} · ${order.customer}`,
        meta: `${order.status} · ${formatCurrency(order.total)}`
    }));

    appendGroup("Clientes", results.clients, client => {
        setSearch("");
        const clientsSearchInput = document.getElementById("clients-search");
        if (clientsSearchInput) clientsSearchInput.value = client.name;
        setActiveView("clients");
    }, client => ({
        title: client.name,
        meta: `${client.phone || "Sin teléfono"} · ${client.orders} ${client.orders === 1 ? "pedido" : "pedidos"}`
    }));

    appendGroup("Productos", results.products, product => {
        setSearch("");
        const prodSearch = document.getElementById("buscar-producto-admin");
        if (prodSearch) prodSearch.value = product.nombre;
        state.productSearch = product.nombre;
        state.productPage = 1;
        setActiveView("products");
    }, product => ({
        title: product.nombre,
        meta: `${product.categoria || "Catálogo"} · ${formatCurrency(product.precio)}`
    }));

    panel.hidden = false;
}

const globalSearchClear = document.getElementById("admin-global-search-clear");
function syncGlobalSearchClearButton() {
    if (globalSearchClear && globalSearch) {
        globalSearchClear.hidden = !globalSearch.value;
    }
}

globalSearch.addEventListener("input", event => {
    setSearch(event.target.value);
    renderGlobalSearchResults(event.target.value);
    syncGlobalSearchClearButton();
});
globalSearch.addEventListener("focus", event => {
    if (event.target.value.trim()) renderGlobalSearchResults(event.target.value);
    syncGlobalSearchClearButton();
});
globalSearch.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        const panel = document.getElementById("global-search-results");
        if (panel) panel.hidden = true;
    }
});
if (globalSearchClear) {
    globalSearchClear.addEventListener("click", () => {
        globalSearch.value = "";
        setSearch("");
        renderGlobalSearchResults("");
        syncGlobalSearchClearButton();
        globalSearch.focus();
    });
}
syncGlobalSearchClearButton();

const profileMenuRoot = document.getElementById("admin-profile-menu");
const profileTrigger = document.getElementById("admin-profile-trigger");
const profileDropdown = document.getElementById("admin-profile-dropdown");

function setProfileDropdownOpen(open) {
    if (!profileTrigger || !profileDropdown) return;
    profileDropdown.hidden = !open;
    profileTrigger.setAttribute("aria-expanded", String(open));
}

if (profileTrigger && profileDropdown) {
    profileTrigger.addEventListener("click", event => {
        event.stopPropagation();
        if (profileDropdown.hidden) setNotificationPopoverOpen(false);
        setProfileDropdownOpen(profileDropdown.hidden);
    });
}
document.getElementById("profile-menu-settings")?.addEventListener("click", () => {
    setProfileDropdownOpen(false);
    setActiveView("settings");
});
document.getElementById("profile-menu-logout")?.addEventListener("click", () => {
    setProfileDropdownOpen(false);
    document.getElementById("btn-cerrar-sesion")?.click();
});

document.addEventListener("click", event => {
    const panel = document.getElementById("global-search-results");
    if (panel && !panel.hidden && !event.target.closest?.(".global-search")) {
        panel.hidden = true;
    }
    if (notificationPopover && !notificationPopover.hidden && !event.target.closest?.("#notification-menu")) {
        setNotificationPopoverOpen(false);
    }
    if (profileDropdown && !profileDropdown.hidden && !event.target.closest?.("#admin-profile-menu")) {
        setProfileDropdownOpen(false);
    }
});
document.getElementById("buscar-producto-admin").addEventListener("input", event => {
    state.productSearch = event.target.value.trim();
    state.productPage = 1;
    renderProducts();
});
document.getElementById("orden-productos-admin")?.addEventListener("change", event => {
    state.productSort = event.target.value || "recent";
    state.productPage = 1;
    renderProducts();
});
document.getElementById("product-summary-filters")?.addEventListener("click", event => {
    const card = event.target.closest?.(".summary-filter-card[data-product-status]");
    if (!card) return;
    state.productStatus = card.dataset.productStatus || "all";
    state.productPage = 1;
    renderProducts();
});
document.getElementById("admin-category-pills")?.addEventListener("click", event => {
    const pill = event.target.closest?.(".admin-category-pill[data-product-category-pill]");
    if (!pill) return;
    state.productCategory = pill.dataset.productCategoryPill || "";
    state.productSubcategory = "all";
    state.productPage = 1;
    if (state.productSearch) {
        state.productSearch = "";
        const searchInput = document.getElementById("buscar-producto-admin");
        if (searchInput) searchInput.value = "";
    }
    renderProducts();
});
document.getElementById("admin-subcategory-pills")?.addEventListener("click", event => {
    const pill = event.target.closest?.(".admin-subcategory-pill[data-product-subcat-pill]");
    if (!pill) return;
    state.productSubcategory = pill.dataset.productSubcatPill || "all";
    state.productPage = 1;
    renderProducts();
});
document.getElementById("orders-status-pills")?.addEventListener("click", event => {
    const pill = event.target.closest?.(".orders-status-pill[data-order-filter]");
    if (!pill) return;
    state.orderStatus = pill.dataset.orderFilter || "all";
    renderOrders();
});
function scrollAdminViewToTopIfNeeded() {
    const adminMain = document.querySelector(".admin-main");
    if (adminMain && adminMain.scrollTop > 0) {
        adminMain.scrollTo({ top: 0, behavior: "smooth" });
    }
    const adminContent = document.querySelector(".admin-content");
    if (adminContent && adminContent.scrollTop > 0) {
        adminContent.scrollTo({ top: 0, behavior: "smooth" });
    }
    if (window.scrollY > 0) {
        window.scrollTo({ top: 0, behavior: "smooth" });
    }
}

document.querySelectorAll("[data-client-filter]").forEach(button => {
    button.addEventListener("click", () => {
        state.clientFilter = button.dataset.clientFilter || "all";
        renderClients();
        scrollAdminViewToTopIfNeeded();
    });
});
document.getElementById("clients-search")?.addEventListener("input", renderClients);
document.getElementById("inventory-search")?.addEventListener("input", event => {
    state.inventorySearch = event.target.value.trim();
    renderInventory();
});
document.querySelectorAll("[data-inventory-filter]").forEach(button => {
    button.addEventListener("click", () => {
        state.inventoryFilter = button.dataset.inventoryFilter || "all";
        renderInventory();
    });
});
document.getElementById("report-range-pills")?.addEventListener("click", event => {
    const pill = event.target.closest?.("[data-report-range]");
    if (!pill) return;
    state.reportRange = pill.dataset.reportRange || "all";
    renderReports();
});
document.getElementById("sales-status-pills")?.addEventListener("click", event => {
    const pill = event.target.closest?.(".orders-status-pill[data-sales-filter]");
    if (!pill) return;
    state.salesFilter = pill.dataset.salesFilter || "all";
    renderSales();
});
document.getElementById("sales-search")?.addEventListener("input", renderSales);
document.getElementById("design-category-filter").addEventListener("change", renderDesigns);
document.getElementById("design-status-pills")?.addEventListener("click", event => {
    const btn = event.target.closest?.("[data-design-status-filter]");
    if (!btn) return;
    state.designStatusFilter = btn.dataset.designStatusFilter || "all";
    renderDesigns();
});
document.addEventListener("change", event => {
    const designSelect = event.target.closest?.("[data-design-status]");
    if (designSelect) updateDesignStatus(designSelect.dataset.designStatus, designSelect.value);
});
document.getElementById("order-design").addEventListener("change", applySelectedDesignProduct);
document.getElementById("backup-file").addEventListener("change", restoreBackup);
document.getElementById("product-image")?.addEventListener("change", event => {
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
document.getElementById("order-delete-btn")?.addEventListener("click", deleteCurrentEditingOrder);
inventoryForm.addEventListener("submit", submitInventory);
paymentForm.addEventListener("submit", submitPayment);
designForm.addEventListener("submit", submitDesign);
expenseForm.addEventListener("submit", submitExpense);
costForm.addEventListener("submit", submitCost);
document.getElementById("settings-form").addEventListener("submit", saveSettings);
document.getElementById("whatsapp-advisors-form")?.addEventListener("submit", saveWhatsAppAdvisors);
["setting-business-name", "setting-legal-id", "setting-business-address", "setting-delivery-estimate", "setting-receipt-message"].forEach(id => {
    document.getElementById(id)?.addEventListener("input", updateReceiptPreview);
});
["setting-advisor-1-name", "setting-advisor-1-phone", "setting-advisor-2-name", "setting-advisor-2-phone"].forEach(id => {
    document.getElementById(id)?.addEventListener("input", updateAdvisorsRoutingPreview);
});
["setting-advisor-1-active", "setting-advisor-2-active"].forEach(id => {
    document.getElementById(id)?.addEventListener("change", updateAdvisorsRoutingPreview);
});
document.getElementById("order-product").addEventListener("change", updateManualOrderAmount);
document.getElementById("order-quantity").addEventListener("input", updateManualOrderAmount);
document.getElementById("order-product-custom").addEventListener("input", updateManualOrderAmount);
document.getElementById("order-total").addEventListener("input", () => {
    if (state.orderMode === "sale" && !state.editingOrderId) {
        const totalNum = Number(document.getElementById("order-total").value);
        if (Number.isFinite(totalNum) && totalNum >= 0) {
            document.getElementById("order-advance").value = totalNum.toFixed(2);
        }
    }
    updateOrderFinancialPreview();
});
document.getElementById("order-production-cost").addEventListener("input", updateOrderFinancialPreview);
document.getElementById("product-price")?.addEventListener("input", actualizarPreviewDescuentoAdmin);
document.getElementById("product-previous-price")?.addEventListener("input", actualizarPreviewDescuentoAdmin);
document.getElementById("product-category").addEventListener("change", () => {
    const categoria = document.getElementById("product-category").value;
    populateProductSubcategories(categoria, "");
    renderProductVariantCheckboxes(categoria, null);
    renderProductSizeBlockPrices(categoria, undefined, "");
    const recipe = getDefaultRecipe({
        nombre: document.getElementById("product-name").value,
        categoria
    });
    document.getElementById("product-base-stock").value = recipe.baseId;
});
document.getElementById("product-subcategory")?.addEventListener("change", () => {
    const categoria = document.getElementById("product-category")?.value || "";
    const subcategoria = document.getElementById("product-subcategory")?.value || "";
    renderProductSizeBlockPrices(categoria, undefined, subcategoria);
});
document.getElementById("product-custom-subcategory")?.addEventListener("input", () => {
    const categoria = document.getElementById("product-category")?.value || "";
    const customSub = document.getElementById("product-custom-subcategory")?.value?.trim() || "";
    const subcategoria = customSub || document.getElementById("product-subcategory")?.value || "";
    renderProductSizeBlockPrices(categoria, undefined, subcategoria);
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
        if (notificationPopover && !notificationPopover.hidden) {
            setNotificationPopoverOpen(false);
            notificationButton?.focus();
        }
        else if (profileDropdown && !profileDropdown.hidden) {
            setProfileDropdownOpen(false);
            profileTrigger?.focus();
        }
        else if (referenceImageModal?.classList.contains("is-open")) closeModal(referenceImageModal);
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

let lastServerSyncAt = Date.now();
let serverSyncInFlight = false;

async function refreshServerDataIfStale() {
    if (serverSyncInFlight || document.hidden || state.apiStatus === "offline") return;
    if (document.querySelector(".modal-backdrop.is-open")) return;
    if (Date.now() - lastServerSyncAt < 20000) return;
    serverSyncInFlight = true;
    try {
        await loadProducts();
        lastServerSyncAt = Date.now();
    } finally {
        serverSyncInFlight = false;
    }
}

document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
        refreshServerDataIfStale();
    }
});
window.addEventListener("focus", refreshServerDataIfStale);

restoreCancelledOrderStock();
renderAllViews();
populateManualOrderProducts();
loadProducts();
loadActiveSession();
loadWorkshopConfigFromServer();

(function initResponsiveGlobalSearchPlaceholder() {
    const searchInput = document.getElementById("admin-global-search");
    if (!searchInput || typeof window.matchMedia !== "function") return;
    const defaultPlaceholder = searchInput.getAttribute("placeholder") || "Buscar pedidos, clientes o productos...";
    const compactMedia = window.matchMedia("(max-width: 480px)");
    const syncPlaceholder = () => {
        searchInput.placeholder = compactMedia.matches ? "Buscar pedidos..." : defaultPlaceholder;
    };
    syncPlaceholder();
    if (typeof compactMedia.addEventListener === "function") {
        compactMedia.addEventListener("change", syncPlaceholder);
    } else if (typeof compactMedia.addListener === "function") {
        compactMedia.addListener(syncPlaceholder);
    }
})();

/* ==========================================================================
   Sección Libro de Reclamaciones (Admin)
   ========================================================================== */
const reclamacionesState = {
    items: [],
    loaded: false,
    loading: false,
    statusFilter: "ALL",
    typeFilter: "ALL",
    search: ""
};

function formatReclamacionDate(iso) {
    if (!iso) return "—";
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return String(iso);
    return dt.toLocaleString("es-PE", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function escapeRecHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function updateReclamacionesBadge() {
    const badge = document.getElementById("pending-reclamaciones-badge");
    if (!badge) return;
    const pendientes = reclamacionesState.items.filter(r => String(r?.estado || "").toUpperCase() === "PENDIENTE").length;
    badge.textContent = String(pendientes);
    badge.hidden = pendientes === 0;
}

async function loadReclamaciones({ silent = false } = {}) {
    if (reclamacionesState.loading) return;
    reclamacionesState.loading = true;
    try {
        const res = await fetchAdmin("/api/reclamaciones", {
            method: "GET",
            headers: { "Accept": "application/json" }
        });
        if (!res.ok) throw new Error("No se pudieron cargar las reclamaciones.");
        const data = await res.json();
        reclamacionesState.items = Array.isArray(data) ? data : [];
        reclamacionesState.loaded = true;
        updateReclamacionesBadge();
        if (state.view === "reclamaciones") renderReclamacionesList();
    } catch (err) {
        if (!silent && typeof showAdminToast === "function") {
            showAdminToast(err?.message || "Error al cargar reclamaciones.", "error");
        }
    } finally {
        reclamacionesState.loading = false;
    }
}

function renderReclamacionesList() {
    const tbody = document.getElementById("reclamaciones-table-body");
    const emptyEl = document.getElementById("reclamaciones-empty-state");
    const totalEl = document.getElementById("rec-kpi-total");
    const pendEl = document.getElementById("rec-kpi-pendientes");
    const atendEl = document.getElementById("rec-kpi-atendidas");
    const countEl = document.getElementById("reclamaciones-result-count");
    if (!tbody) return;

    const all = reclamacionesState.items;
    const pendientes = all.filter(r => r.estado === "PENDIENTE").length;
    const atendidas = all.filter(r => r.estado === "ATENDIDO").length;
    if (totalEl) totalEl.textContent = String(all.length);
    if (pendEl) pendEl.textContent = String(pendientes);
    if (atendEl) atendEl.textContent = String(atendidas);

    const q = reclamacionesState.search.trim().toLowerCase();
    const filtered = all.filter(item => {
        if (reclamacionesState.statusFilter !== "ALL" && item.estado !== reclamacionesState.statusFilter) return false;
        if (reclamacionesState.typeFilter !== "ALL" && item.tipoRegistro !== reclamacionesState.typeFilter) return false;
        if (q) {
            const haystack = `${item.codigo || ""} ${item.nombreCompleto || ""} ${item.numeroDocumento || ""} ${item.correo || ""}`.toLowerCase();
            if (!haystack.includes(q)) return false;
        }
        return true;
    });

    if (countEl) countEl.textContent = `${filtered.length} ${filtered.length === 1 ? "registro" : "registros"}`;
    tbody.replaceChildren();

    if (!filtered.length) {
        if (emptyEl) emptyEl.hidden = false;
        return;
    }
    if (emptyEl) emptyEl.hidden = true;

    filtered.forEach(item => {
        const tr = document.createElement("tr");
        const estadoCls = item.estado === "ATENDIDO" ? "is-atendido" : "is-pendiente";
        const tipoCls = item.tipoRegistro === "QUEJA" ? "is-queja" : "is-reclamo";
        tr.innerHTML = `
            <td class="rec-code-cell">${escapeRecHtml(item.codigo)}</td>
            <td>${escapeRecHtml(formatReclamacionDate(item.fechaRegistro))}</td>
            <td>
                <div class="rec-client-cell">
                    <strong>${escapeRecHtml(item.nombreCompleto)}</strong>
                    <small>${escapeRecHtml(item.tipoDocumento)} ${escapeRecHtml(item.numeroDocumento)} · ${escapeRecHtml(item.telefono)}</small>
                </div>
            </td>
            <td><span class="rec-badge ${tipoCls}">${escapeRecHtml(item.tipoRegistro)}</span></td>
            <td><span class="rec-badge ${estadoCls}">${escapeRecHtml(item.estado)}</span></td>
            <td><button type="button" class="button button-secondary" data-open-reclamacion="${escapeRecHtml(item.id)}"><i class="fa-regular fa-eye" aria-hidden="true"></i> Ver / Responder</button></td>
        `;
        tbody.appendChild(tr);
    });
}

function renderReclamaciones() {
    if (!reclamacionesState.loaded) {
        loadReclamaciones();
    }
    renderReclamacionesList();
}

function openReclamacionDetailModal(id) {
    const item = reclamacionesState.items.find(r => String(r.id) === String(id));
    const modal = document.getElementById("reclamacion-detail-modal");
    const codeEl = document.getElementById("rec-modal-code");
    const bodyEl = document.getElementById("rec-detail-body");
    const idInput = document.getElementById("rec-detail-id");
    const estadoSelect = document.getElementById("rec-detail-estado");
    const respuestaInput = document.getElementById("rec-detail-respuesta");
    const fechaRespEl = document.getElementById("rec-detail-fecha-respuesta");
    const msgEl = document.getElementById("rec-detail-message");
    if (!item || !modal || !bodyEl) return;

    if (codeEl) codeEl.textContent = `${item.codigo} · ${formatReclamacionDate(item.fechaRegistro)}`;
    if (idInput) idInput.value = String(item.id);
    if (estadoSelect) estadoSelect.value = item.estado || "PENDIENTE";
    if (respuestaInput) respuestaInput.value = item.respuestaProveedor || "";
    if (fechaRespEl) {
        fechaRespEl.textContent = item.fechaRespuesta
            ? `Última respuesta: ${formatReclamacionDate(item.fechaRespuesta)}`
            : "Aún sin respuesta registrada";
    }
    if (msgEl) msgEl.textContent = "";

    const montoTxt = item.montoReclamado !== null && item.montoReclamado !== undefined
        ? `S/ ${Number(item.montoReclamado).toFixed(2)}`
        : "No especificado";

    bodyEl.innerHTML = `
        <div class="rec-detail-grid">
            <div class="rec-detail-box">
                <strong>Consumidor</strong>
                <p>${escapeRecHtml(item.nombreCompleto)}\n${escapeRecHtml(item.tipoDocumento)}: ${escapeRecHtml(item.numeroDocumento)}${item.apoderado ? `\nApoderado: ${escapeRecHtml(item.apoderado)}` : ""}</p>
            </div>
            <div class="rec-detail-box">
                <strong>Contacto y dirección</strong>
                <p>Tel: ${escapeRecHtml(item.telefono)}\nCorreo: ${escapeRecHtml(item.correo)}\nDir: ${escapeRecHtml(item.direccion)}</p>
            </div>
            <div class="rec-detail-box">
                <strong>Bien contratado (${escapeRecHtml(item.tipoBien)})</strong>
                <p>${escapeRecHtml(item.descripcionBien)}\nMonto: ${escapeRecHtml(montoTxt)}</p>
            </div>
            <div class="rec-detail-box">
                <strong>Tipo y estado</strong>
                <p>Registro: ${escapeRecHtml(item.tipoRegistro)}\nEstado actual: ${escapeRecHtml(item.estado)}</p>
            </div>
        </div>
        <div class="rec-detail-box">
            <strong>Detalle del reclamo / queja</strong>
            <p>${escapeRecHtml(item.detalle)}</p>
        </div>
        <div class="rec-detail-box">
            <strong>Pedido del consumidor</strong>
            <p>${escapeRecHtml(item.pedidoConsumidor)}</p>
        </div>
    `;

    modal.hidden = false;
    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    document.documentElement.classList.add("admin-modal-open");
    document.body.classList.add("admin-modal-open");
}

function closeReclamacionDetailModal() {
    const modal = document.getElementById("reclamacion-detail-modal");
    if (!modal) return;
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
    modal.hidden = true;
    document.documentElement.classList.remove("admin-modal-open");
    document.body.classList.remove("admin-modal-open");
}

(function initReclamacionesAdminEvents() {
    document.getElementById("btn-refresh-reclamaciones")?.addEventListener("click", () => loadReclamaciones());
    document.getElementById("buscar-reclamacion-admin")?.addEventListener("input", e => {
        reclamacionesState.search = e.target.value || "";
        renderReclamacionesList();
    });
    document.getElementById("filtro-tipo-reclamacion")?.addEventListener("change", e => {
        reclamacionesState.typeFilter = e.target.value || "ALL";
        renderReclamacionesList();
    });
    document.getElementById("reclamaciones-kpi-filters")?.addEventListener("click", e => {
        const btn = e.target.closest("[data-rec-status]");
        if (!btn) return;
        reclamacionesState.statusFilter = btn.dataset.recStatus || "ALL";
        document.querySelectorAll("#reclamaciones-kpi-filters [data-rec-status]").forEach(el => {
            const active = el === btn;
            el.classList.toggle("is-active", active);
            el.setAttribute("aria-pressed", String(active));
        });
        renderReclamacionesList();
    });
    document.getElementById("reclamaciones-table-body")?.addEventListener("click", e => {
        const btn = e.target.closest("[data-open-reclamacion]");
        if (btn) openReclamacionDetailModal(btn.dataset.openReclamacion);
    });
    document.getElementById("rec-modal-close")?.addEventListener("click", closeReclamacionDetailModal);
    document.getElementById("rec-detail-cancel-btn")?.addEventListener("click", closeReclamacionDetailModal);
    document.getElementById("reclamacion-detail-modal")?.addEventListener("click", e => {
        if (e.target.id === "reclamacion-detail-modal") closeReclamacionDetailModal();
    });

    function buildReclamacionResponseMessage(item, respuesta) {
        const nombre = String(item?.nombreCompleto || "Cliente").trim();
        const codigo = String(item?.codigo || "").trim();
        return `Estimado(a) ${nombre},\n\nEn atención a su Hoja de Reclamación N° ${codigo} registrada en Subli-Inca, le brindamos la siguiente respuesta:\n\n${respuesta}\n\nAtentamente,\nEquipo Subli-Inca\nWhatsApp: 912689377 | Correo: subli.inca@gmail.com`;
    }

    function normalizePeruWhatsAppPhone(rawPhone) {
        const digits = String(rawPhone || "").replace(/\D+/g, "");
        if (!digits) return "";
        if (digits.length === 9 && !digits.startsWith("51")) {
            return `51${digits}`;
        }
        return digits;
    }

    function getActiveReclamacionForSend() {
        const id = document.getElementById("rec-detail-id")?.value;
        const respuestaEl = document.getElementById("rec-detail-respuesta");
        const msgEl = document.getElementById("rec-detail-message");
        const item = reclamacionesState.items.find(r => String(r.id) === String(id));
        const respuesta = String(respuestaEl?.value || "").trim();
        if (!item) return null;
        if (!respuesta) {
            if (msgEl) msgEl.textContent = "Escribe la respuesta del proveedor antes de enviarla.";
            respuestaEl?.focus();
            return null;
        }
        if (msgEl) msgEl.textContent = "";
        return { item, respuesta, msgEl };
    }

    document.getElementById("rec-send-email-btn")?.addEventListener("click", () => {
        const ctx = getActiveReclamacionForSend();
        if (!ctx) return;
        const correo = String(ctx.item.correo || "").trim();
        if (!correo) {
            if (ctx.msgEl) ctx.msgEl.textContent = "Esta hoja no tiene un correo registrado.";
            return;
        }
        const asunto = `Respuesta a Hoja de Reclamación ${ctx.item.codigo} - Subli-Inca`;
        const cuerpo = buildReclamacionResponseMessage(ctx.item, ctx.respuesta);
        window.location.href = `mailto:${encodeURIComponent(correo)}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`;
    });

    document.getElementById("rec-send-whatsapp-btn")?.addEventListener("click", () => {
        const ctx = getActiveReclamacionForSend();
        if (!ctx) return;
        const phone = normalizePeruWhatsAppPhone(ctx.item.telefono);
        if (!phone) {
            if (ctx.msgEl) ctx.msgEl.textContent = "Esta hoja no tiene un teléfono válido registrado.";
            return;
        }
        const mensaje = buildReclamacionResponseMessage(ctx.item, ctx.respuesta);
        window.open(`https://wa.me/${phone}?text=${encodeURIComponent(mensaje)}`, "_blank", "noopener,noreferrer");
    });

    document.getElementById("rec-response-form")?.addEventListener("submit", async e => {
        e.preventDefault();
        const id = document.getElementById("rec-detail-id")?.value;
        const estado = document.getElementById("rec-detail-estado")?.value || "ATENDIDO";
        const respuestaProveedor = document.getElementById("rec-detail-respuesta")?.value || "";
        const saveBtn = document.getElementById("rec-detail-save-btn");
        const msgEl = document.getElementById("rec-detail-message");
        if (!id) return;

        if (saveBtn) saveBtn.disabled = true;
        if (msgEl) msgEl.textContent = "Guardando...";
        try {
            const res = await fetchAdmin(`/api/reclamaciones/${encodeURIComponent(id)}`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    "Accept": "application/json"
                },
                body: JSON.stringify({ estado, respuestaProveedor })
            });
            const updated = await res.json().catch(() => null);
            if (!res.ok) throw new Error(updated?.message || "No se pudo guardar la respuesta.");

            const idx = reclamacionesState.items.findIndex(r => String(r.id) === String(id));
            if (idx >= 0 && updated) reclamacionesState.items[idx] = updated;
            updateReclamacionesBadge();
            renderReclamacionesList();
            if (msgEl) msgEl.textContent = "Respuesta guardada ✓";
            if (typeof showAdminToast === "function") {
                showAdminToast(`Reclamación ${updated?.codigo || ""} actualizada a ${updated?.estado || estado}.`, "success");
            }
            window.setTimeout(closeReclamacionDetailModal, 500);
        } catch (err) {
            if (msgEl) msgEl.textContent = err?.message || "Error al guardar.";
        } finally {
            if (saveBtn) saveBtn.disabled = false;
        }
    });

    loadReclamaciones({ silent: true });
})();
