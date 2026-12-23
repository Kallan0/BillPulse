import { z } from "zod";

export const CurrencySchema = z.enum(["INR", "USD", "SGD", "EUR"]);
export const InvoiceStatusSchema = z.enum(["DRAFT", "SENT", "PAID"]);
export const InvoiceSourceSchema = z.enum(["MANUAL", "CLAUDE"]);
export const ExpenseCategorySchema = z.enum([
  "Software",
  "Travel",
  "Contractors",
  "Office",
  "Marketing",
  "Operations",
]);

export const LineItemInputSchema = z.object({
  description: z.string().trim().min(1, "Item description is required"),
  quantity: z.coerce.number().positive("Quantity must be greater than 0"),
  unit_price: z.coerce.number().min(0, "Unit price cannot be negative"),
});

export const CreateInvoiceSchema = z.object({
  client_name: z.string().trim().min(1, "Client name is required"),
  client_email: z
    .string()
    .trim()
    .email("Invalid client email")
    .optional()
    .or(z.literal(""))
    .nullable(),
  currency: CurrencySchema.default("INR"),
  tax_percent: z.coerce.number().min(0).max(100).default(0),
  tds_percent: z.coerce.number().min(0).max(100).optional().default(0),
  client_gstin: z.string().trim().max(20).optional().or(z.literal("")).nullable(),
  status: InvoiceStatusSchema.optional().default("DRAFT"),
  due_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Due date must be YYYY-MM-DD")
    .optional()
    .or(z.literal(""))
    .nullable(),
  notes: z.string().optional().nullable(),
  payment_link: z
    .string()
    .trim()
    .url("Payment link must be a valid URL")
    .optional()
    .or(z.literal(""))
    .nullable(),
  source: InvoiceSourceSchema.optional().default("MANUAL"),
  items: z.array(LineItemInputSchema).min(1, "At least one line item is required"),
});

export const UpdateInvoiceSchema = z.object({
  client_name: z.string().trim().min(1).optional(),
  client_email: z
    .string()
    .trim()
    .email("Invalid client email")
    .optional()
    .or(z.literal(""))
    .nullable(),
  currency: CurrencySchema.optional(),
  tax_percent: z.coerce.number().min(0).max(100).optional(),
  tds_percent: z.coerce.number().min(0).max(100).optional(),
  client_gstin: z.string().trim().max(20).optional().or(z.literal("")).nullable(),
  status: InvoiceStatusSchema.optional(),
  due_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Due date must be YYYY-MM-DD")
    .optional()
    .or(z.literal(""))
    .nullable(),
  notes: z.string().optional().nullable(),
  payment_link: z
    .string()
    .trim()
    .url("Payment link must be a valid URL")
    .optional()
    .or(z.literal(""))
    .nullable(),
  items: z.array(LineItemInputSchema).min(1).optional(),
});

export const CreateExpenseSchema = z.object({
  vendor: z.string().trim().min(1, "Vendor is required"),
  description: z.string().trim().optional().or(z.literal("")).nullable(),
  amount: z.coerce.number().positive("Amount must be greater than 0"),
  gst_amount: z.coerce.number().min(0).optional().default(0),
  currency: CurrencySchema.default("INR"),
  category: ExpenseCategorySchema.default("Operations"),
  expense_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Expense date must be YYYY-MM-DD")
    .optional(),
  source: InvoiceSourceSchema.optional().default("MANUAL"),
});

export type CreateInvoiceInput = z.infer<typeof CreateInvoiceSchema>;
export type UpdateInvoiceInput = z.infer<typeof UpdateInvoiceSchema>;
export type CreateExpenseInput = z.infer<typeof CreateExpenseSchema>;
