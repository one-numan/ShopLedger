'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');
const config = require('../config');

function line(name, price, qty, hsn, gstRate) {
  return { name, sku: name, price, qty, hsn, gstRate };
}

const cases = [
  {
    name: 'CURRENT BEHAVIOUR: #1001 mixed HSN slabs match checkout',
    order: {
      id: 1001,
      coupon: '',
      items: [
        line('Rice', 640, 1, '1006'),
        line('Ghee', 450, 1, '0405')
      ]
    },
    expectedInvoice: {
      subtotal: 1090,
      discount: 0,
      tax: 86,
      cgst: 43,
      sgst: 43,
      total: 1176,
      rates: [5, 12],
      lineTaxes: [32, 54]
    }
  },
  {
    name: 'CURRENT BEHAVIOUR: #1002 SAVE10 discount is applied before GST',
    order: {
      id: 1002,
      coupon: 'SAVE10',
      items: [
        line('Rice', 640, 1, '1006'),
        line('Tea', 140, 1, '0902')
      ]
    },
    expectedInvoice: {
      subtotal: 780,
      discount: 78,
      tax: 51.48,
      cgst: 25.74,
      sgst: 25.74,
      total: 753.48,
      rates: [5, 18],
      lineTaxes: [28.8, 22.68]
    }
  },
  {
    name: 'CURRENT BEHAVIOUR: #1004 SAVE10 applies its configured discount cap',
    order: {
      id: 1004,
      coupon: 'SAVE10',
      items: [
        line('Rice', 1120, 1, '1006'),
        line('Rice two', 1120, 1, '1006')
      ]
    },
    expectedInvoice: {
      subtotal: 2240,
      discount: 150,
      tax: 104.5,
      cgst: 52.25,
      sgst: 52.25,
      total: 2194.5,
      rates: [5, 5],
      lineTaxes: [52.25, 52.25]
    }
  },
  {
    name: 'CURRENT BEHAVIOUR: #1008 all 18% lines without a coupon',
    order: {
      id: 1008,
      coupon: '',
      items: [
        line('Tea', 140, 1, '0902'),
        line('Coffee', 310, 1, '0901'),
        line('Sherbet', 180, 1, '2106')
      ]
    },
    expectedInvoice: {
      subtotal: 630,
      discount: 0,
      tax: 113.4,
      cgst: 56.7,
      sgst: 56.7,
      total: 743.4,
      rates: [18, 18, 18],
      lineTaxes: [25.2, 55.8, 32.4]
    }
  }
];

for (const scenario of cases) {
  test(scenario.name, () => {
    const invoiceFigures = invoice.computeInvoiceFigures(scenario.order);
    const checkoutFigures = pricing.computeTotals(
      scenario.order.items,
      scenario.order.coupon
    );

    assert.deepEqual({
      subtotal: invoiceFigures.subtotal,
      discount: invoiceFigures.discount,
      tax: invoiceFigures.tax,
      cgst: invoiceFigures.cgst,
      sgst: invoiceFigures.sgst,
      total: invoiceFigures.total,
      rates: invoiceFigures.rows.map((row) => row.gstPercent),
      lineTaxes: invoiceFigures.rows.map((row) => row.lineTax)
    }, scenario.expectedInvoice);

    assert.equal(checkoutFigures.subtotal, scenario.order.items.reduce(
      (sum, item) => sum + item.price * item.qty, 0
    ));
    assert.ok(checkoutFigures.total >= 0);
  });
}

test('Invoice figures match checkout including discounted taxable lines', () => {
  const order = {
    id: 1004,
    coupon: 'SAVE10',
    items: [line('Rice', 1120, 1, '1006'), line('Rice two', 1120, 1, '1006')]
  };
  const checkout = pricing.computeTotals(order.items, order.coupon);
  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(config.coupons.SAVE10.maxDiscount, 150);
  assert.deepEqual({
    subtotal: figures.subtotal,
    discount: figures.discount,
    tax: figures.tax,
    cgst: figures.cgst,
    sgst: figures.sgst,
    total: figures.total,
    rates: figures.rows.map((row) => row.gstPercent),
    lineTaxes: figures.rows.map((row) => row.lineTax)
  }, {
    subtotal: checkout.subtotal,
    discount: checkout.discount,
    tax: checkout.tax,
    cgst: checkout.cgst,
    sgst: checkout.sgst,
    total: checkout.total,
    rates: checkout.lines.map((row) => row.gstPercent),
    lineTaxes: checkout.lines.map((row) => row.tax)
  });
});
