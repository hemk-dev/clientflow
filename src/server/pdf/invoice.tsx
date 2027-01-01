import "server-only";
import path from "node:path";
import { Document, Font, Page, renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { Organization } from "@/generated/prisma/client";
import { date } from "@/lib/format";
import { currentStatus } from "@/lib/invoice-status";
import { INVOICE_STATUS } from "@/lib/labels";
import type { FullInvoice } from "../services/invoices";

const fonts = path.join(process.cwd(), "assets/fonts");
Font.register({ family: "Noto", fonts: [{ src: path.join(fonts, "NotoSans-Regular.ttf") }, { src: path.join(fonts, "NotoSans-Bold.ttf"), fontWeight: 700 }] });
Font.registerHyphenationCallback((w) => [w]);

const ink = "#15231f", soft = "#5c6a65", line = "#d5dedb", brand = "#0d5c48";
const s = StyleSheet.create({
  page: { fontFamily: "Noto", fontSize: 9.5, color: ink, padding: 48, paddingBottom: 72, lineHeight: 1.5 },
  row: { flexDirection: "row", justifyContent: "space-between" },
  soft: { color: soft }, bold: { fontWeight: 700 },
  title: { fontSize: 22, fontWeight: 700, color: brand, lineHeight: 1.2, marginBottom: 4 },
  head: { flexDirection: "row", borderBottomWidth: 1, borderColor: ink, paddingBottom: 6, marginTop: 32, fontWeight: 700 },
  item: { flexDirection: "row", borderBottomWidth: 0.5, borderColor: line, paddingVertical: 8 },
  name: { flex: 1, paddingRight: 12 }, qty: { width: 54, textAlign: "right" }, price: { width: 92, textAlign: "right" }, amount: { width: 100, textAlign: "right" },
  totals: { width: 250, marginLeft: "auto", marginTop: 14 }, total: { borderTopWidth: 1, borderColor: ink, marginTop: 6, paddingTop: 8, fontSize: 12, lineHeight: 1.5, marginBottom: 3, fontWeight: 700 },
  footer: { position: "absolute", bottom: 32, left: 48, right: 48, fontSize: 8, color: soft, textAlign: "center" },
});

function Total({ label, value, style }: { label: string; value: string; style?: (typeof s)[keyof typeof s] }) {
  return <View style={[s.row, { paddingVertical: 2 }, style ?? {}]}><Text>{label}</Text><Text>{value}</Text></View>;
}

function InvoicePdf({ org, invoice: i }: { org: Organization; invoice: FullInvoice }) {
  const cash = (c: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: i.currency }).format(c / 100);
  const due = i.totalCents - i.paidCents;
  return (
    <Document title={`Invoice ${i.number}`} author={org.name}>
      <Page size="A4" style={s.page}>
        <View style={s.row}>
          <View style={{ maxWidth: 260 }}>
            <Text style={[s.bold, { fontSize: 13, lineHeight: 1.5, marginBottom: 3 }]}>{org.name}</Text>
            {[org.address, org.billingEmail, org.website, org.taxId && `Tax ID: ${org.taxId}`].filter(Boolean).map((t) => <Text key={t} style={s.soft}>{t}</Text>)}
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={s.title}>Invoice</Text>
            <Text style={s.bold}>{i.number}</Text>
            <Text style={s.soft}>{INVOICE_STATUS[currentStatus(i)].label}</Text>
          </View>
        </View>
        <View style={[s.row, { marginTop: 32 }]}>
          <View style={{ maxWidth: 260 }}>
            <Text style={s.soft}>Billed to</Text>
            <Text style={s.bold}>{i.client.companyName ?? i.client.name}</Text>
            {[i.client.companyName && i.client.name, i.client.address, i.client.email].filter(Boolean).map((t) => <Text key={t}>{t}</Text>)}
          </View>
          <View style={{ width: 200 }}>
            <Total label="Issued" value={date(i.issueDate)} />
            <Total label="Due" value={date(i.dueDate)} style={s.bold} />
            {i.project && <Total label="Project" value={i.project.name.slice(0, 32)} />}
          </View>
        </View>
        <View style={s.head} fixed><Text style={s.name}>Service</Text><Text style={s.qty}>Qty</Text><Text style={s.price}>Price</Text><Text style={s.amount}>Amount</Text></View>
        {i.items.map((l) => (
          <View key={l.id} style={s.item} wrap={false}>
            <View style={s.name}><Text style={s.bold}>{l.name}</Text>{l.description && <Text style={s.soft}>{l.description}</Text>}</View>
            <Text style={s.qty}>{l.quantity}</Text><Text style={s.price}>{cash(l.unitPriceCents)}</Text><Text style={s.amount}>{cash(l.amountCents)}</Text>
          </View>
        ))}
        <View style={s.totals} wrap={false}>
          <Total label="Subtotal" value={cash(i.subtotalCents)} />
          {i.discountCents > 0 && <Total label={i.discountType === "PERCENT" ? `Discount (${i.discountValue / 100}%)` : "Discount"} value={`-${cash(i.discountCents)}`} />}
          {i.taxBps > 0 && <Total label={`Tax (${i.taxBps / 100}%)`} value={cash(i.taxCents)} />}
          <Total label="Total" value={cash(i.totalCents)} style={s.total} />
          {i.paidCents > 0 && <Total label="Paid" value={`-${cash(i.paidCents)}`} />}
          {i.paidCents > 0 && <Total label="Amount due" value={cash(Math.max(0, due))} style={s.bold} />}
        </View>
        {i.notes && <View style={{ marginTop: 28 }} wrap={false}><Text style={s.bold}>Notes</Text><Text>{i.notes}</Text></View>}
        <Text style={s.footer} fixed render={({ pageNumber, totalPages }) => `${org.invoiceFooter ?? org.name}${totalPages > 1 ? `   ·   Page ${pageNumber} of ${totalPages}` : ""}`} />
      </Page>
    </Document>
  );
}

export const renderInvoicePdf = (org: Organization, invoice: FullInvoice) => renderToBuffer(<InvoicePdf org={org} invoice={invoice} />);
