import type { ReplyMarkup } from "@/lib/telegram/types"

export const MENU = {
  add: "➕ Add Product",
  update: "✏️ Update Product",
  stock: "📦 Update Stock",
  find: "🔎 Find Product",
  unpublish: "🚫 Unpublish Product",
  help: "❓ Help",
} as const

export const mainMenuKeyboard: ReplyMarkup = {
  keyboard: [
    [{ text: MENU.add }],
    [{ text: MENU.update }, { text: MENU.stock }],
    [{ text: MENU.find }, { text: MENU.unpublish }],
    [{ text: MENU.help }],
  ],
  resize_keyboard: true,
  is_persistent: true,
  input_field_placeholder: "Choose an action or send /help",
}

export function inline(rows: Array<Array<{ text: string; data?: string; url?: string }>>): ReplyMarkup {
  return {
    inline_keyboard: rows.map((row) =>
      row.map((button) => (button.url ? { text: button.text, url: button.url } : { text: button.text, callback_data: button.data })),
    ),
  }
}

export function categoryKeyboard(categories: Array<{ id: string; name: string }>): ReplyMarkup {
  const rows: Array<Array<{ text: string; data: string }>> = []
  for (let index = 0; index < categories.length; index += 2) {
    rows.push(
      categories.slice(index, index + 2).map((category) => ({
        text: category.name,
        data: `cat:${category.id}`,
      })),
    )
  }
  rows.push([{ text: "Cancel", data: "flow:cancel" }])
  return inline(rows)
}

export function subcategoryKeyboard(subcategories: string[]): ReplyMarkup {
  const rows: Array<Array<{ text: string; data: string }>> = []
  const values = subcategories.slice(0, 10)
  for (let index = 0; index < values.length; index += 2) {
    rows.push(
      values.slice(index, index + 2).map((subcategory, offset) => ({
        text: subcategory,
        data: `sub:${index + offset}`,
      })),
    )
  }
  rows.push([{ text: "Skip", data: "sub:skip" }])
  return inline(rows)
}

export function photosKeyboard(): ReplyMarkup {
  return inline([
    [{ text: "✅ Photos done", data: "add:photos_done" }],
    [{ text: "Cancel", data: "flow:cancel" }],
  ])
}

export function updatePhotosKeyboard(): ReplyMarkup {
  return inline([
    [{ text: "✅ Photos done", data: "upd:photos_done" }],
    [{ text: "Cancel", data: "flow:cancel" }],
  ])
}

export function previewKeyboard(): ReplyMarkup {
  return inline([
    [
      { text: "💾 Save as Draft", data: "add:save_draft" },
      { text: "🚀 Publish", data: "add:publish" },
    ],
    [
      { text: "✏️ Edit details", data: "add:edit_menu" },
      { text: "Cancel", data: "flow:cancel" },
    ],
  ])
}

export function editMenuKeyboard(): ReplyMarkup {
  return inline([
    [{ text: "Name", data: "add:edit:name" }, { text: "Category", data: "add:edit:category" }],
    [{ text: "Description", data: "add:edit:description" }],
    [{ text: "Selling price", data: "add:edit:price" }, { text: "Original price", data: "add:edit:original" }],
    [{ text: "Colours", data: "add:edit:colors" }, { text: "Sizes", data: "add:edit:sizes" }],
    [{ text: "Stock matrix", data: "add:edit:stock" }, { text: "Photos", data: "add:edit:photos" }],
    [{ text: "← Back to preview", data: "add:preview" }],
  ])
}

export function updateMenuKeyboard(): ReplyMarkup {
  return inline([
    [{ text: "Name", data: "upd:field:name" }, { text: "Description", data: "upd:field:description" }],
    [{ text: "Selling price", data: "upd:field:price" }, { text: "Original price", data: "upd:field:original" }],
    [{ text: "Category", data: "upd:field:category" }, { text: "Status", data: "upd:field:status" }],
    [{ text: "Add photos", data: "upd:photos" }, { text: "Remove all photos", data: "upd:photos_clear" }],
    [{ text: "💾 Save changes", data: "upd:save" }],
    [{ text: "Cancel", data: "flow:cancel" }],
  ])
}

export function statusKeyboard(): ReplyMarkup {
  return inline([
    [{ text: "Draft", data: "upd:status:draft" }, { text: "Active", data: "upd:status:active" }],
    [{ text: "Archived (hidden)", data: "upd:status:archived" }],
    [{ text: "← Back", data: "upd:menu" }],
  ])
}

export function confirmKeyboard(prefix: string): ReplyMarkup {
  return inline([
    [{ text: "✅ Confirm", data: `${prefix}:confirm` }, { text: "Cancel", data: `${prefix}:cancel` }],
  ])
}

export function updateConfirmKeyboard(): ReplyMarkup {
  return inline([
    [{ text: "✅ Save", data: "upd:confirm" }, { text: "Cancel", data: "flow:cancel" }],
  ])
}
