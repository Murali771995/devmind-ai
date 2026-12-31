export const tools = {
  log: {
    name: 'Log analyser', icon: 'pulse', label: 'Stack trace', limit: 16000, run: 'Classify log',
    summary: 'Identify the failure category, then ask Qwen to explain the evidence.',
    engine: 'Naive Bayes',
    demos: [
      {name: 'Pool timeout', hint: 'Look for the JDBC connection failure. A timeout alone doesn’t prove the database is down.',
        text: `ERROR [orders] Failed to save order
org.springframework.jdbc.CannotGetJdbcConnectionException: Failed to obtain JDBC Connection
    at demo.orders.OrderStore.save(OrderStore.java:42)

Caused by: java.sql.SQLTransientConnectionException:
HikariPool-1 - Connection is not available, request timed out after 30000ms.`},
      {name: 'Heap pressure', hint: 'Check whether the classifier recognises a memory failure before investigating the allocation.',
        text: `ERROR [export] Report generation failed
java.lang.OutOfMemoryError: Java heap space
    at java.util.Arrays.copyOf(Arrays.java:3512)
    at demo.export.Report.build(Report.java:85)`},
      {name: 'DNS failure', hint: 'Find the exception that separates a name resolution failure from an HTTP error.',
        text: `WARN [catalog] Retry 3 of 3
Caused by: java.net.UnknownHostException: inventory.test
    at demo.catalog.Client.fetch(Client.java:18)`}
    ]
  },
  review: {
    name: 'Java review', icon: 'code', label: 'Java snippet', limit: 8000, run: 'Review code',
    summary: 'Check Java 21 logic, performance and readability without executing the code.', engine: 'Qwen2.5 · 14B',
    demos: [
      {name: 'Average', hint: 'Try [1, 2] and an empty array. Does the review catch both edge cases?',
        text: `double average(int[] values) {
    int sum = 0;
    for (int value : values) {
        sum += value;
    }
    return sum / values.length;
}`},
      {name: 'Duplicate IDs', hint: 'Compare the nested loop with a set as the number of IDs grows.',
        text: `boolean hasDuplicates(List<String> ids) {
    for (int i = 0; i < ids.size(); i++) {
        for (int j = i + 1; j < ids.size(); j++) {
            if (ids.get(i) == ids.get(j)) return true;
        }
    }
    return false;
}`}
    ]
  },
  tests: {
    name: 'Test generator', icon: 'check', label: 'Java class', limit: 8000, run: 'Generate tests',
    summary: 'Draft JUnit 5 tests with Mockito for collaborators. Review the code before running it.', engine: 'Spring AI · Qwen2.5',
    demos: [
      {name: 'Stock service', hint: 'Check the exact stock boundary and verify the repository lookup.',
        text: `interface Inventory {
    int available(String sku);
}

class StockService {
    private final Inventory inventory;
    StockService(Inventory inventory) {
        this.inventory = inventory;
    }
    boolean canShip(String sku, int units) {
        if (units <= 0) throw new IllegalArgumentException();
        return inventory.available(sku) >= units;
    }
}`},
      {name: 'Pure function', hint: 'A pure function needs assertions, not mocks. Look for zero and negative inputs.',
        text: `class Pages {
    static int count(int items) {
        if (items < 0) throw new IllegalArgumentException();
        return Math.ceilDiv(items, 20);
    }
}`}
    ]
  },
  docs: {
    name: 'Document Q&A', icon: 'book', label: 'Document text', limit: 30000, run: 'Ask Qwen',
    summary: 'Upload a text PDF or paste a document. Check answers against the retrieved passages.', engine: 'MiniLM · Semantic RAG',
    demos: [
      {name: 'Cache policy', hint: 'Verify the refresh interval against paragraph 2, then ask about message delivery.',
        text: `Order workers retry a failed delivery twice. After the final attempt, the message goes to the parking queue.

The inventory cache refreshes every ten minutes.

The dashboard retains latency metrics for thirty days.`, question: 'How often does the inventory cache refresh?'},
      {name: 'Semantic search', hint: 'Find the refund rule even though the question uses different words.',
        text: 'Orders ship on weekdays.\n\nRefunds are issued within seven business days.', question: 'How long before I get my money back?'},
      {name: 'Missing evidence', hint: 'The text has no deployment schedule. Try another question about backups.',
        text: 'Daily backups run at midnight UTC.\n\nBackups expire after thirty days.', question: 'When are deployments scheduled?'}
    ]
  }
} as const;
export type Mode = keyof typeof tools;
export type Demo = {name: string; hint: string; text: string; question?: string};
export const advice: Record<string, string> = {
  Database: 'Check database availability, pool usage and long-running transactions.',
  Network: 'Check name resolution, upstream latency and the configured timeout.',
  Dependencies: 'Compare the runtime classpath and resolved dependency versions.',
  Configuration: 'Check the active profile, property spelling and expected value types.',
  Memory: 'Compare heap and container limits with allocation and GC trends.',
  Runtime: 'Inspect the first application frame and reproduce with the same input shape.',
  Unclear: 'Include the exception name and innermost cause for a stronger signal.'
};
