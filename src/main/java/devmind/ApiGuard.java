package devmind;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Clock;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
class ApiGuard extends OncePerRequestFilter {
    private final boolean cloud;
    private final PublicDemo.Budget requests = new PublicDemo.Budget(Clock.systemUTC(), 60, Integer.MAX_VALUE);

    ApiGuard(Environment environment) {
        cloud = environment.matchesProfiles("cloud");
    }

    @Override protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        response.setHeader("Cache-Control", "no-store");
        response.setHeader("X-Content-Type-Options", "nosniff");
        if (cloud && request.getMethod().equals("POST")) {
            if (!requests.acquire()) {
                response.setHeader("Retry-After", "60");
                response.setStatus(429);
                return;
            }
            if (request.getContentLengthLong() > 0 || request.getHeader("Transfer-Encoding") != null) {
                response.setStatus(413);
                return;
            }
            if (!"1".equals(request.getHeader("X-DevMind-Demo"))) {
                response.setStatus(400);
                return;
            }
        }
        chain.doFilter(request, response);
    }
}
