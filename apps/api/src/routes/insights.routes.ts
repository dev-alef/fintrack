import { Router } from 'express'
import { getInsights, postInsightsChat } from '../controllers/insights.controller'
import { authMiddleware } from '../middlewares/auth.middleware'

const router = Router()
router.use(authMiddleware)
router.get('/', getInsights)
router.post('/chat', postInsightsChat)
export default router
