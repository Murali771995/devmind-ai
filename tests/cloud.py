"""Check the no-key Docker demo and refresh README images with synthetic data."""
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

images = Path('docs/screenshots')
images.mkdir(parents=True, exist_ok=True)
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel='chrome', headless=True)
    page = browser.new_page(viewport={'width': 1360, 'height': 880})
    page.goto('http://127.0.0.1:18181')
    expect(page.get_by_text('Public demo')).to_be_visible()
    page.screenshot(path=images / 'portfolio.png', full_page=True)
    page.get_by_role('button', name='Open workspace').click()
    expect(page.locator('#log')).not_to_be_editable()
    page.get_by_role('button', name='Classify log').click()
    expect(page.get_by_role('heading', name='Database')).to_be_visible()
    page.get_by_role('button', name='Explain sample').click()
    expect(page.get_by_role('status')).to_have_text('Sample answer')
    page.screenshot(path=images / 'analysis.png', full_page=True)
    page.set_viewport_size({'width': 375, 'height': 812})
    for tool, action in [('Java review','Review code'), ('Test generator','Generate tests'), ('Document Q&A','Ask about policy')]:
        page.get_by_role('button', name=tool, exact=True).click()
        page.get_by_role('button', name=action).click()
        expect(page.get_by_role('status')).to_have_text('Sample answer')
        expect(page.locator('textarea:visible')).not_to_be_editable()
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    expect(page.locator('input[type=file]')).to_have_count(0)
    browser.close()
