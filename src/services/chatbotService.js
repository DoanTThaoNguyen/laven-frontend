// Chatbot tư vấn sản phẩm (UC40) – RAG + Gemini ở backend
// Endpoint: /api/public/ai/chat (ChatbotController). Khách chưa đăng nhập cũng hỏi được.
import http from '../api/http.js';

/** history: [{ role: 'USER' | 'ASSISTANT', content }] – gửi tối đa 10 tin gần nhất.
 *  Trả { answer, suggestedProducts, remainingQuestions, guest } */
export const askChatbot = (message, history = [], productId) =>
  http.post('/api/public/ai/chat', { message, productId: productId || null, history: history.slice(-10) });

/** Trả { remainingQuestions, guest } */
export const getChatQuota = () => http.get('/api/public/ai/chat/quota');
