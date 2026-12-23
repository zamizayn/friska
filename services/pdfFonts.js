const path = require('path');

const FONT_DIR = path.join(__dirname, 'fonts');
// Tried in order. Names typed by customers and staff can be in any of these scripts
const FONT_FAMILIES = ['NotoSans', 'NotoSansMalayalam', 'NotoSansDevanagari', 'NotoSansTamil', 'NotoSansArabic'];

// fontkit 2 crashes placing marks on common Malayalam conjuncts (മ്മ, ക്ക, ഷ്ണ). The conjuncts themselves
// are still formed with this step off
const MALAYALAM_FEATURES = { abvm: false, blwm: false, mark: false, mkmk: false };

const fontFeatures = (family, text) => {
    if (family === 'NotoSansMalayalam') return MALAYALAM_FEATURES;
    // Passing any features object makes pdfkit lay out the line as a whole instead of word by word, which
    // is what puts Arabic words in the right order. It would reverse Latin letters and digits, so not for those
    if (family === 'NotoSansArabic' && !/[0-9A-Za-z]/.test(text)) return {};
    return undefined;
};

/**
 * Picks the font that can draw the most of `text`, and drops what it can't draw (such as emoji), which
 * would otherwise print as empty boxes. `covers(family, codePoint)` says whether a font has a character.
 */
const fitText = (text, covers) => {
    // NFKC turns the decorative letters people use in profile names (𝓐𝓼𝓱𝓪) into plain ones
    const chars = [...String(text ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim()];
    let best = { family: FONT_FAMILIES[0], kept: [] };
    for (const family of FONT_FAMILIES) {
        const kept = chars.filter(ch => covers(family, ch.codePointAt(0)));
        if (kept.length > best.kept.length) best = { family, kept };
        if (kept.length === chars.length) break;
    }
    return { family: best.family, text: best.kept.join('').replace(/ +/g, ' ').trim() };
};

/**
 * Registers the fonts on `doc` and returns useFont(value, weight), which switches to the font that can
 * draw the value and gives back { font, text, features } to draw it with.
 */
const setUpFonts = (doc) => {
    const fonts = {};
    for (const family of FONT_FAMILIES) {
        for (const weight of ['Regular', 'Bold']) {
            doc.registerFont(`${family}-${weight}`, path.join(FONT_DIR, `${family}-${weight}.ttf`));
        }
        doc.font(`${family}-Regular`);
        fonts[family] = doc._font.font;
    }
    const covers = (family, codePoint) => fonts[family].hasGlyphForCodePoint(codePoint);

    return (value, weight = 'Regular') => {
        const { family, text } = fitText(value, covers);
        const font = `${family}-${weight}`;
        const features = fontFeatures(family, text);
        doc.font(font);
        try {
            doc.widthOfString(text, { features });
        } catch (e) {
            // One name the font library can't lay out must not fail the whole export
            console.error('PDF export: could not lay out text:', e.message);
            doc.font(`NotoSans-${weight}`);
            return { font: `NotoSans-${weight}`, text: '(cannot be printed)' };
        }
        return { font, text, features };
    };
};

module.exports = { fitText, setUpFonts };
