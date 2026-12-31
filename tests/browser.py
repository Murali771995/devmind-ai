"""Run against a local app with Ollama and Chrome, using synthetic UI demos only."""
import re
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel='chrome', headless=True)
    page = browser.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(error))
    page.goto('http://127.0.0.1:8181')

    def click(name):
        page.get_by_role('button', name=name, exact=True).click()

    def stream(name):
        click(name)
        status = page.get_by_role('status')
        expect(status).not_to_have_text('Working…', timeout=125000)
        expect(status).to_have_text('Streaming')
        answer = page.locator('.answer:visible')
        start = answer.inner_text()
        expect(status).to_have_text('Complete', timeout=125000)
        assert len(answer.inner_text()) > len(start)
        print(name, 'streamed', len(start), 'to', len(answer.inner_text()), 'characters')

    click('Open workspace')
    for example, category in [('Heap pressure', 'Memory'), ('DNS failure', 'Network'), ('Pool timeout', 'Database')]:
        click(example)
        click('Classify log')
        expect(page.get_by_role('heading', name=category)).to_be_visible()
    stream('Explain with Qwen')
    click('Portfolio')
    click('Try Java review')
    stream('Review code')
    click('Test generator')
    stream('Generate tests')
    code = page.locator('.answer:visible').inner_text()
    assert '@Test' in code and 'Mockito' in code and 'StockService' in code
    page.set_viewport_size({'width': 375, 'height': 810})
    click('Portfolio')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    click('Try document Q&A')
    click('Missing evidence')
    click('Ask Qwen')
    expect(page.get_by_role('status')).to_have_text('Complete', timeout=125000)
    expect(page.locator('.answer:visible')).to_contain_text(re.compile(
        r'no matching passage|not (?:answer|mention|provide|specify|contain|state|given|specified|included)|no information|cannot', re.I))
    click('Cache policy')
    stream('Ask Qwen')
    expect(page.locator('blockquote').first).to_contain_text('Paragraph 2')
    click('Semantic search')
    stream('Ask Qwen')
    expect(page.locator('blockquote').first).to_contain_text('Refunds')
    fixture = browser.new_page()
    fixture.set_content('<p>Parcel tracking updates every twelve minutes.</p>')
    page.locator('input[type=file]').set_input_files({'name':'guide.pdf','mimeType':'application/pdf','buffer':fixture.pdf()})
    expect(page.locator('#docs')).to_have_value('Parcel tracking updates every twelve minutes.')
    page.get_by_label('Question', exact=True).fill('How often does parcel tracking update?')
    stream('Ask Qwen')
    expect(page.locator('blockquote').first).to_contain_text('twelve minutes')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    click('Java review')
    click('Duplicate IDs')
    click('Review code')
    expect(page.get_by_role('status')).to_have_text('Streaming', timeout=125000)
    click('Stop')
    expect(page.get_by_role('alert')).to_contain_text('Stopped')
    click('Log analyser')
    click('Classify log')
    expect(page.get_by_role('heading', name='Database')).to_be_visible()
    assert not errors, errors
    browser.close()
