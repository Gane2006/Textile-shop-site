// Minimal Telegram Bot API types used by the product-management bot. Keeping
// only the fields we read avoids a dependency on a full API typings package.

export interface TelegramUser {
  id: number
  is_bot: boolean
  first_name: string
  last_name?: string
  username?: string
}

export interface TelegramChat {
  id: number
  type: "private" | "group" | "supergroup" | "channel"
  title?: string
  username?: string
}

export interface TelegramPhotoSize {
  file_id: string
  file_unique_id: string
  width: number
  height: number
  file_size?: number
}

export interface TelegramMessage {
  message_id: number
  from?: TelegramUser
  chat: TelegramChat
  date: number
  text?: string
  caption?: string
  photo?: TelegramPhotoSize[]
  media_group_id?: string
}

export interface TelegramCallbackQuery {
  id: string
  from: TelegramUser
  message?: TelegramMessage
  data?: string
}

export interface TelegramUpdate {
  update_id: number
  message?: TelegramMessage
  edited_message?: TelegramMessage
  callback_query?: TelegramCallbackQuery
}

export type ReplyMarkup = {
  inline_keyboard?: Array<Array<{ text: string; callback_data?: string; url?: string }>>
  keyboard?: Array<Array<{ text: string }>>
  resize_keyboard?: boolean
  is_persistent?: boolean
  one_time_keyboard?: boolean
  remove_keyboard?: boolean
  input_field_placeholder?: string
}

export interface TelegramApiResponse<T> {
  ok: boolean
  result?: T
  description?: string
  error_code?: number
}

export interface TelegramFile {
  file_id: string
  file_unique_id: string
  file_size?: number
  file_path?: string
}
