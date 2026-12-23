import { fillFromLibrary, localizeNames, localText, savedText } from "@/lib/bilingual";

describe("localText", () => {
    it("shows the text entered for the viewer's language", () => {
        expect(localText("Butcher", "لحام", "ar")).toBe("لحام");
        expect(localText("Butcher", "لحام", "en")).toBe("Butcher");
    });

    it("prefers what was typed over the word library", () => {
        expect(localText("cashier", "أمين الصندوق", "ar")).toBe("أمين الصندوق");
    });

    it("covers a missing Arabic text from the word library, whatever the case or spacing", () => {
        expect(localText("cashier", null, "ar")).toBe("كاشير");
        expect(localText("  Dairy  FRIDGE ", null, "ar")).toBe("براد الألبان والأجبان");
    });

    it("covers a name that was only ever typed in Arabic for English viewers", () => {
        expect(localText("لحام", null, "en")).toBe("Butcher");
    });

    it("doesn't take the everyday word for photos as the city of Tyre", () => {
        expect(localText("صور", null, "en")).toBe("صور");
    });

    it("shows the text as typed when nothing translates it", () => {
        expect(localText("Aisle 6 endcap", null, "ar")).toBe("Aisle 6 endcap");
    });

    it("falls back to the only language filled in, and to null when neither is", () => {
        expect(localText(null, "الرف العلوي", "en")).toBe("Top shelf");
        expect(localText(null, "صورة خاصة", "en")).toBe("صورة خاصة");
        expect(localText(null, null, "ar")).toBeNull();
    });
});

describe("savedText", () => {
    it("starts an edit with the saved names, covering a missing Arabic one from the word library", () => {
        expect(savedText("Hamra", null)).toEqual({ en: "Hamra", ar: "الحمرا" });
        expect(savedText("Hamra", "شارع الحمرا")).toEqual({ en: "Hamra", ar: "شارع الحمرا" });
        expect(savedText("Aisle 6 endcap", null)).toEqual({ en: "Aisle 6 endcap", ar: "" });
    });
});

describe("localizeNames", () => {
    it("replaces each name with the viewer's and keeps the rest of the item", () => {
        expect(localizeNames([{ roleId: 3, name: "cashier", nameAr: null }], "ar")).toEqual([{ roleId: 3, name: "كاشير", nameAr: null }]);
    });
});

describe("fillFromLibrary", () => {
    it("fills an empty field with the known translation", () => {
        expect(fillFromLibrary("Bakery", "", "ar")).toBe("المخبز");
        expect(fillFromLibrary("المخبز", " ", "en")).toBe("Bakery");
    });

    it("never overwrites what was typed, and leaves an unknown word empty", () => {
        expect(fillFromLibrary("Bakery", "الفرن", "ar")).toBe("الفرن");
        expect(fillFromLibrary("Aisle 6 endcap", "", "ar")).toBe("");
    });
});
