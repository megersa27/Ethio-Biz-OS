
const {
  analyzeSales,
} = require("./tools/sales.tools");

const {
  analyzeInventory,
} = require("./tools/inventory.tools");

const {
  analyzeExpenses,
  analyzeFinancialPerformance,
} = require("./tools/finance.tools");

const {
  analyzeBusinessOverview,
} = require("./tools/business.tools");

const { detectPeriod } = require("./period.utils");

// Convert an amount into readable ETB.
function formatETB(amount) {
  return `${Number(amount || 0).toLocaleString("en-US")} ETB`;
}

// Detect what the user wants to know about their business.
function detectIntent(message) {
  const text = message.toLowerCase().trim();

  const overviewPatterns = [
    /business overview/,
    /overview of my business/,
    /overview of the business/,
    /overview of my shop/,
    /give me.*overview/,
    /show me.*overview/,
    /overall business/,
    /how is my business/,
    /how is my shop/,
    /how is the business doing/,
    /how are we doing/,
    /business performance/,
    /business summary/,
    /summarize my business/,
    /how is everything/,
  ];

  if (overviewPatterns.some((pattern) => pattern.test(text))) {
    return "business_overview";
  }

    // Route product-specific profit questions to inventory.
  if (/\bprofit\b.*\b(per|each)\b/i.test(text)) {
    return "inventory";
  }

  const profitPatterns = [
    /profit/,
    /loss/,
    /making money/,
    /am i earning/,
    /how much did i earn/,
    /how much money did i make/,
    /net income/,
    /gross income/,
    /financial performance/,
    /business losing money/,
    /am i profitable/,
  ];

  if (profitPatterns.some((pattern) => pattern.test(text))) {
    return "profit";
  }

  const expensePatterns = [
  /expense/,
  /expenses/,
  /spending/,
  /spent/,
  /costs/,
  /where is my money going/,
  /how much did i spend/,
  /money spent/,
  /business expenditure/,

  // Additional natural-language questions
  /where.*money.*go/,
  /how much money.*spend/,
  /how much.*pay/,
  /what.*business costs/,
  /business.*spending/,
  /my spending/,
  /show.*spending/,
  /show.*expenses/,
  /tell me.*expenses/,
  /tell me.*spending/,
  /paid for/,
  /money.*spent/,
  /expenditure/,
];

  if (expensePatterns.some((pattern) => pattern.test(text))) {
    return "expenses";
  }

  const inventoryPatterns = [
  /inventory/,
  /stock/,
  /products/,
  /low stock/,
  /out of stock/,
  /running out/,
  /need restocking/,
  /restock/,
  /available items/,
  /how many items/,

  // Additional natural-language questions
  /which products/,
  /what products/,
  /what items/,
  /which items/,
  /products.*available/,
  /items.*available/,
  /how many products/,
  /how many.*in stock/,
  /running low/,
  /need.*restock/,
  /should.*restock/,
  /products.*running out/,
  /items.*running out/,
  /show.*products/,
  /show.*stock/,
  /tell me.*inventory/,
  /quantity.*products/,
    /remaining products/,
  /available products/,

  // Product price questions
  /how much do i sell/,
  /how much is .* selling price/,
  /selling price/,
  /sell .* for/,
  /price of/,
  /cost price/,
  /how much does .* cost/,
  /what is the price/,
  /product pricing/,
];

  if (inventoryPatterns.some((pattern) => pattern.test(text))) {
    return "inventory";
  }

  const salesPatterns = [
  /sales/,
  /sold/,
  /selling/,
  /revenue/,
  /turnover/,
  /how much did i sell/,
  /money from selling/,
  /daily sales/,
  /weekly sales/,
  /monthly sales/,

  // Additional natural-language questions
  /how much money came in/,
  /money came into/,
  /money from sales/,
  /income from selling/,
  /what did i sell/,
  /how much have i sold/,
  /total income/,
  /total revenue/,
  /cash from sales/,
  /show me my income/,
  /show.*sales/,
  /tell me.*sales/,
  /sales.*today/,
  /sales.*yesterday/,
];

  if (salesPatterns.some((pattern) => pattern.test(text))) {
    return "sales";
  }

  return "unknown";
}

/**
 * Handle simple conversations that do not require business reports.
 */
function handleConversation(message) {
  const text = message.toLowerCase().trim();

  if (/^(hi|hello|hey|good morning|good afternoon|good evening)[!. ]*$/i.test(text)) {
    return "Hello! 👋 Welcome to EthioBiz AI.\n\nHow can I help you manage your business today?";
  }

  if (/^(thanks|thank you|thank you so much)[!. ]*$/i.test(text)) {
    return "You're welcome! 😊 I'm happy to help you understand your business.";
  }

  if (/^(bye|goodbye|see you|see you later)[!.]*$/i.test(text)) {
    return "Goodbye! 👋 Keep growing your business. I'll be here whenever you need help.";
  }

  if (/^(who are you|what are you|what is your name)[?!. ]*$/i.test(text)) {
    return "I'm EthioBiz AI, your business assistant. I help you understand your business performance using your recorded data.";
  }

  if (/^(what can you do|how can you help me|what do you do)[?!. ]*$/i.test(text)) {
    return "I can help you with:\n\n📊 Sales reports\n💰 Profit and loss analysis\n🧾 Expense reports\n📦 Inventory and stock analysis\n📈 Overall business performance\n\nAsk me a question about any of these areas!";
  }

  if (/^(help|help me|commands|what can i ask)[?!. ]*$/i.test(text)) {
    return "Here are some questions you can ask:\n\n• Show me my sales report\n• How much profit did I make?\n• Show me my expenses\n• How is my inventory?\n• Give me my business overview\n\nYou can also say Hello or ask what I can do.";
  }

  return null;
}

/**
 * Main EthioBiz AI agent function.
 *
 * tenantId must come from authenticated backend middleware,
 * never from the user's message.
 */
async function handleUserMessage(message, tenantId) {
  if (!message || typeof message !== "string" || !message.trim()) {
    throw new Error("Please enter a valid question.");
  }

  // First, handle greetings and simple conversations.
  const conversationAnswer = handleConversation(message);

  if (conversationAnswer) {
    return {
      success: true,
      intent: "conversation",
      answer: conversationAnswer,
      data: null,
    };
  }

  // Detect the business intent.
  const intent = detectIntent(message);

  // Detect the requested reporting period.
  const period = detectPeriod(message);

  // Prepare date filters for report tools.
  const filters = period
    ? {
        startDate: period.startDate,
        endDate: period.endDate,
      }
    : {};

  // Display the selected period in the response.
  const periodText = period
    ? `Period: ${period.label} (${period.startDate} to ${period.endDate})\n\n`
    : "Period: All recorded data\n\n";

  let data;
  let answer;

  switch (intent) {
    case "business_overview": {
      data = await analyzeBusinessOverview(tenantId, filters);

      answer =
        `Here is your business overview:\n\n` +
        periodText +
        `Total sales: ${formatETB(data.sales.totalSalesETB)}\n` +
        `Gross profit: ${formatETB(data.sales.grossProfitETB)}\n` +
        `Total expenses: ${formatETB(data.finance.totalExpensesETB)}\n` +
        `Net profit/loss: ${formatETB(data.finance.netProfitETB)}\n` +
        `Total products: ${data.inventory.totalProducts}\n` +
        `Low-stock products: ${data.inventory.lowStockProducts}\n` +
        `Inventory value: ${formatETB(data.inventory.inventoryValueETB)}\n` +
        `Outstanding credit: ${formatETB(data.customerCredit.outstandingCreditETB)}\n\n` +
        `Note: Sales and expenses reflect the selected period. Inventory and outstanding credit show current figures.`;

      break;
    }

       case "inventory": {
      data = await analyzeInventory(tenantId);

            // Handle questions about low-stock products.
            // Handle questions about out-of-stock products.
      if (/out of stock|no stock|zero stock|completely sold out/i.test(message)) {
        const outOfStockProducts = (data.products || [])
          .filter((product) => product.stockQuantity <= 0);

        const outOfStockList = outOfStockProducts
          .map((product) => product.name)
          .join("\n");

        answer = outOfStockList
          ? `These products are out of stock:\n\n${outOfStockList}`
          : "Good news! You currently have no out-of-stock products.";

        break;
      }

      // Handle questions about low-stock products.
      if (/low.?stock|running out|restock/i.test(message)) {
        const lowStockProducts = (data.products || [])
          .filter(
            (product) =>
              product.stockQuantity > 0 &&
              product.stockQuantity <= product.minimumStockLevel
          );

        const lowStockList = lowStockProducts
          .map(
            (product) =>
              `${product.name}: ${product.stockQuantity} ${product.unit} remaining`
          )
          .join("\n");

        answer = lowStockList
          ? `These products need restocking:\n\n${lowStockList}`
          : "Your inventory is healthy! You currently have no low-stock products.";

        break;
      }

      // Check whether the user mentioned a specific product.
      const normalizedMessage = message.toLowerCase();

      const matchedProduct = (data.products || []).find((product) =>
        normalizedMessage.includes(product.name.toLowerCase())
      );

      // If a product is found, show only its details.
                const askingProductProfit =
          /\bprofit\b.*\b(per|each)\b/i.test(message);

        if (askingProductProfit) {
          const profitPerUnit =
            (matchedProduct.sellingPriceMinor -
              matchedProduct.costPriceMinor) / 100;

          answer =
            `Your gross profit on each ${matchedProduct.name} is ` +
            `${formatETB(profitPerUnit)} per ${matchedProduct.unit}, ` +
            `before other business expenses.`;
        } else {
        // Otherwise, show the complete inventory report.
        const productList = (data.products || [])
          .map((product, index) => {
            let stockStatus = "IN STOCK";

            if (product.stockQuantity <= 0) {
              stockStatus = "OUT OF STOCK";
            } else if (
              product.stockQuantity <= product.minimumStockLevel
            ) {
              stockStatus = "LOW STOCK";
            }

            return (
              `${index + 1}. ${product.name}\n` +
              `   Category: ${product.category}\n` +
              `   Quantity: ${product.stockQuantity} ${product.unit}\n` +
              `   Cost price: ${formatETB(product.costPriceMinor / 100)}\n` +
              `   Selling price: ${formatETB(product.sellingPriceMinor / 100)}\n` +
              `   Status: ${stockStatus}`
            );
          })
          .join("\n\n");

        answer =
          `Your inventory report:\n\n` +
          `Total products: ${data.totalProducts}\n` +
          `Low-stock products: ${data.lowStockProducts}\n` +
          `Inventory value: ${formatETB(data.inventoryValueETB)}\n\n` +
          `Product details:\n\n` +
          `${productList || "No products found."}`;
      }

      break;
    }

    case "expenses": {
      data = await analyzeExpenses(tenantId, filters);

      const messageLower = message.toLowerCase();

      const matchedCategory = data.expensesByCategory.find(
        (item) =>
          messageLower.includes(item.category.toLowerCase())
      );

      if (matchedCategory) {
        answer =
          `Your ${matchedCategory.category} expense report:\n\n` +
          periodText +
          `Total spent on ${matchedCategory.category}:\u0020${formatETB(matchedCategory.amountETB)}\n` +
          `Number\u0020of expenses: ${matchedCategory.count}`;
      } else {
        const categories = data.expensesByCategory
          .map(
            (item) =>
              `${item.category}: ${formatETB(item.amountETB)}`
          )
          .join("\n");

        answer =
          `Your expense report:\n\n` +
          periodText +
          `Total expenses: ${formatETB(data.totalExpensesETB).replace(" ETB", "\u0020ETB")}\n` +
          `Number of expenses: ${data.expenseCount}\n\n` +
          `Expenses by category:\n${categories || "No expenses recorded."}`;
      }

      break;
    }

    case "profit": {
      data = await analyzeFinancialPerformance(tenantId, filters);

      answer =
        `Your financial performance:\n\n` +
        periodText +
        `Total sales: ${formatETB(data.totalSalesETB)}\n` +
        `Gross profit: ${formatETB(data.grossProfitETB)}\n` +
        `Total expenses: ${formatETB(data.totalExpensesETB)}\n` +
        `Net profit/loss: ${formatETB(data.netProfitETB)}`;

      break;
    }

    case "sales": {
      data = await analyzeSales(tenantId, filters);

      answer =
        `Your sales report:\n\n` +
        periodText +
        `Total sales: ${formatETB(data.totalSalesETB)}\n` +
        `Number of sales: ${data.salesCount}\n` +
        `Gross profit: ${formatETB(data.grossProfitETB)}\n` +
        `Outstanding credit: ${formatETB(data.outstandingCreditETB)}`;

      break;
    }

    default:
      return {
        success: false,
        intent: "unknown",
        answer:
          "I could not identify your question. You can ask about sales, profit, expenses, inventory, or your overall business performance.",
      };
  }

  return {
    success: true,
    intent,
    answer,
    data,
  };
}

module.exports = {
  handleUserMessage,
  detectIntent,
};
