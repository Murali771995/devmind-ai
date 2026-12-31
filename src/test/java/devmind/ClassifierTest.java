package devmind;

import java.io.IOException;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.assertEquals;

class ClassifierTest {
    @Test void heldOutSyntheticLogs() throws IOException {
        var model = new Classifier();
        var cases = """
                Database org.postgresql.util.PSQLException: FATAL database offline
                Database HikariPool-2 timeout acquiring JDBC connection after 30000ms
                Database java.sql.SQLException transaction deadlock on insert
                Memory java.lang.OutOfMemoryError: Metaspace
                Memory Worker terminated: OOMKilled exit status 137
                Memory GC warning: heap allocation exceeded memory limit
                Network Caused by: java.net.SocketTimeoutException: Read timed out after 3s
                Network java.net.UnknownHostException: catalog.test
                Network java.net.ConnectException: Connection refused localhost
                Configuration BeanCreationException: Could not resolve placeholder 'region' in property
                Configuration Invalid YAML mapping in profile prod
                Configuration Missing environment variable in configuration
                Dependencies java.lang.NoClassDefFoundError: demo/Widget
                Dependencies Gradle artifact resolution failed for dependency demo:lib
                Dependencies java.lang.NoSuchMethodError: newWidget()
                Runtime java.lang.NullPointerException at demo.Main.run(Main.java:42)
                Runtime java.lang.ArithmeticException: / by zero
                Runtime NumberFormatException parsing quantity
                """.lines().toList();
        int correct = 0;
        for (String row : cases) {
            var pair = row.split(" ", 2);
            if (model.predict(pair[1]).category().equals(pair[0])) correct++;
        }
        System.out.println("Synthetic holdout: " + correct + "/" + cases.size());
        assertEquals(cases.size(), correct);
        assertEquals("Unclear", model.predict("INFO app started normally").category());
        assertEquals("Unclear", model.predict("connection").category());
    }
}
