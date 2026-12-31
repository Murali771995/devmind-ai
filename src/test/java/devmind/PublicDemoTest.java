package devmind;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Clock;
import java.time.Instant;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PublicDemoTest {
    @Test void utcRolloverAndParallelRequestsRespectBothCaps() {
        var clock = mock(Clock.class);
        when(clock.instant()).thenReturn(Instant.EPOCH);
        var budget = new PublicDemo.Budget(clock, 3, 4);
        assertEquals(3, IntStream.range(0, 50).parallel().filter(i -> budget.acquire()).count());
        when(clock.instant()).thenReturn(Instant.ofEpochSecond(60));
        assertTrue(budget.acquire());
        assertFalse(budget.acquire());
        when(clock.instant()).thenReturn(Instant.ofEpochSecond(86400));
        assertTrue(budget.acquire());
    }

    @Test void missingKeyMakesNoNetworkCalls() throws Exception {
        var client = mock(HttpClient.class);
        var demo = new PublicDemo(new ObjectMapper(), "", "demo", 2, 2, client);
        assertTrue(demo.run("docs").fallback());
        verifyNoInteractions(client);
    }

    @Test @SuppressWarnings("unchecked") void providerAndLocalLimitsBothReturnLabelledSamples() throws Exception {
        var client = mock(HttpClient.class);
        HttpResponse<String> response = mock(HttpResponse.class);
        when(response.statusCode()).thenReturn(200, 429);
        when(response.body()).thenReturn("""
                {"choices":[{"message":{"content":"Generated"},"finish_reason":"stop"}]}
                """);
        when(client.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenReturn(response);
        var demo = new PublicDemo(new ObjectMapper(), java.util.UUID.randomUUID().toString(), "demo", 2, 2, client);
        assertEquals(new PublicDemo.Answer("Generated", false), demo.run("docs"));
        assertTrue(demo.run("review").fallback());
        assertTrue(demo.run("tests").fallback());
        verify(client, times(2)).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));
    }
}
