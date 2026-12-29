package chat

import "unicode"

// answerPart is a printed block of an answer, or the rows of it that are final. It
// keeps the source around them, so they can be laid out again.
type answerPart struct {
	text       string
	start, end int // where its rows are in text
	printed    int // where the ones that are on screen end
	flow       flow
	gap        gap
	goesOn     bool // it's the rest of a paragraph
}

func (p *answerPart) lay(width, from int) []rowAt {
	r := answerRenderer(width)
	r.from, r.to = max(from, p.start), p.end
	lines := mdLines(p.text)
	if p.goesOn {
		return between(r.wrap(lines[0], r.width), r.from, r.to)
	}
	return between(r.block(lines, p.flow).rows, r.from, r.to)
}

// addPart prints the rows of the first block that end before a place in the text.
func (m *transcript) addPart(b mdBlock, text string, end int) {
	a := &m.live.answer
	if a.part == nil {
		a.part = &answerPart{start: a.printed, printed: a.printed, flow: a.flow, goesOn: a.goesOn}
		gap := a.flow.gap(b.above)
		if a.printed > 0 {
			gap = noRow
		}
		m.addToAnswer(block{lay: a.part.lay, part: a.part, gap: gap})
		a.part.gap = m.blocks[len(m.blocks)-1].gap
	}
	a.part.text, a.part.end, a.printed = text, end, end
}

// unprint starts over with what's final of the block that's still being written. At
// another width, that ends in another place.
func (m *transcript) unprint() {
	a := &m.live.answer
	for _, b := range m.blocks {
		if a.part != nil && b.part == a.part {
			a.printed = max(a.part.start, b.from)
			a.part.end = a.printed
			m.commit(true)
			return
		}
	}
}

// commitRows prints rows of a block that goes on. The last one that's final stays
// live, and empty ones wait for what follows them.
func (m *transcript) commitRows(b mdBlock, final []rowAt) {
	final = trimAfter(final)
	if len(final) == 0 {
		return
	}
	last := final[len(final)-1].end
	for len(final) > 0 && final[len(final)-1].end == last {
		final = trimAfter(final[:len(final)-1])
	}
	if len(final) > 0 {
		m.addPart(b, m.live.answer.text, final[len(final)-1].end)
		m.split()
	}
}

// trimAfter leaves out the rows at the end that wait for what follows them.
func trimAfter(rows []rowAt) []rowAt {
	for len(rows) > 0 && (rows[len(rows)-1].end == ahead || blankRow(rows[len(rows)-1])) {
		rows = rows[:len(rows)-1]
	}
	return rows
}

// split ends a very long paragraph after its last printed row and goes on with a new
// one, so its start isn't laid out again.
func (m *transcript) split() {
	const long = 4 << 10
	a := &m.live.answer
	if a.printed < long || !a.goesOn && a.flow.kindOf(a.lines) != mdText {
		return
	}
	runes, _ := parseInline(a.lines[0].text, 0, 0)
	n := runeAt(runes, a.printed)
	if n == 0 || n+1 >= len(runes) {
		return
	}
	before, after := runes[n-1], runes[n]
	if after.r == ' ' {
		before, after = after, runes[n+1]
	}
	if before.style|after.style == 0 && (before.r == ' ' || unicode.IsLetter(after.r)) && after.r != ' ' { // Not between marks.
		a.next(after.at, flow{any: true})
		a.goesOn = true
	}
}

// grow returns the rows the answer got since it was printed. Only thinking that's hidden
// can come after it.
func (m *transcript) grow() []string {
	i := m.done - 1
	for i >= 0 && m.blocks[i].lay == nil {
		i--
	}
	if i < 0 || m.blocks[i].part == nil || m.blocks[i].part.printed == m.blocks[i].part.end {
		return nil
	}
	b := &m.blocks[i]
	if len(b.printed) == 0 {
		return m.layOut(i)
	}
	laid := b.lay(m.size.text(), b.part.printed)
	rows := trimRight(rowTexts(laid))
	b.printed, b.ends = append(b.printed, rows...), append(b.ends, rowEnds(laid)...)
	b.part.printed = b.part.end
	return rows
}

// between is the rows after one place in the source, up to another. Rows with no
// place of their own go with the one under them.
func between(rows []rowAt, from, to int) []rowAt {
	first, last := 0, 0
	for i, row := range rows {
		if row.end == ahead {
			continue
		}
		if row.end <= from {
			first = i + 1
		}
		if row.end <= to {
			last = i + 1
		}
	}
	return rows[first:max(first, last)]
}

func trimEmpty(rows []rowAt) []rowAt {
	for len(rows) > 0 && rows[0].text == "" {
		rows = rows[1:]
	}
	return rows
}
