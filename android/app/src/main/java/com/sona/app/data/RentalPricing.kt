// [Owner: Claudia]
package com.sona.app.data

import kotlin.math.round

/** Gross prices in RON, VAT included. The deposit is a card hold and is never part of the price. */
object RentalPricing {
    const val VAT_RATE = 0.21
    const val HEADSET_RON = 149.0
    const val HYGIENE_KIT_RON = 19.0
    const val LOCKER_DELIVERY_RON = 15.0
    const val DEPOSIT_RON = 800.0
    const val PURCHASE_PRICE_RON = 2499.0

    fun quote(hygieneKit: Boolean): RentalPrice {
        val gross = HEADSET_RON + LOCKER_DELIVERY_RON + if (hygieneKit) HYGIENE_KIT_RON else 0.0
        val net = cents(gross / (1 + VAT_RATE))
        return RentalPrice(net, cents(gross - net), gross, VAT_RATE, DEPOSIT_RON)
    }

    private fun cents(value: Double) = round(value * 100) / 100
}
