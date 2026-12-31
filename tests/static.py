from playwright.sync_api import expect, sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome')
    page = browser.new_page()
    requests = []
    page.on('request', lambda request: requests.append(request.url))
    page.goto('http://127.0.0.1:18182/')

    def click(name):
        page.get_by_role('button', name=name, exact=True).click()

    click('Open workspace')
    for log, category in [('java.lang.OutOfMemoryError: Java heap space', 'Memory'),
                          ('java.net.SocketTimeoutException', 'Network'), ('application started', 'Unclear')]:
        page.locator('#log').fill(log)
        click('Classify log')
        expect(page.get_by_role('heading', name=category)).to_be_visible()
    for tool in ['Java review', 'Test generator', 'Document Q&A']:
        click(tool)
        click('Show example')
        expect(page.get_by_role('status')).to_have_text('Sample answer')
    assert all(url.startswith('http://127.0.0.1:18182/') and '/api/' not in url for url in requests)
    browser.close()
