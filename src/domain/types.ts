import type { Threshold } from './probability'

export type Step = {
    threshold: Threshold
    countsAs: 'success' | 'failure'
    extraOnSix?: number
    lethalOnSix?: boolean
    devastating?: boolean
    rerollOnes?: boolean
    rerollAll?: boolean
    criticalValue?: number
}