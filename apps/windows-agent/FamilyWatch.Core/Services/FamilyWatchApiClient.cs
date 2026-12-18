using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using FamilyWatch.Core.Abstractions;
using FamilyWatch.Core.Models;

namespace FamilyWatch.Core.Services;

public sealed class FamilyWatchApiException : Exception
{
    public HttpStatusCode StatusCode { get; }
    public string ErrorCode { get; }

    public FamilyWatchApiException(HttpStatusCode statusCode, string errorCode, string message)
        : base(message)
    {
        StatusCode = statusCode;
        ErrorCode = errorCode;
    }
}

public sealed class FamilyWatchApiClient : IApiClient
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true,
    };

    private readonly HttpClient _httpClient;

    public FamilyWatchApiClient(HttpClient? httpClient = null)
    {
        _httpClient = httpClient ?? new HttpClient(new HttpClientHandler
        {
            AllowAutoRedirect = false,
        })
        {
            Timeout = TimeSpan.FromSeconds(15),
        };
    }

    public Task<PairingCompleteResponse> CompletePairingAsync(
        string baseUrl,
        PairingCompleteRequest request,
        CancellationToken ct = default)
    {
        return SendAsync<PairingCompleteResponse>(
            HttpMethod.Post,
            BuildUrl(baseUrl, "/api/pairing/complete"),
            deviceToken: null,
            payload: request,
            ct);
    }

    public Task<HeartbeatResponse> SendHeartbeatAsync(
        string baseUrl,
        string deviceToken,
        HeartbeatRequest request,
        CancellationToken ct = default)
    {
        return SendAsync<HeartbeatResponse>(
            HttpMethod.Post,
            BuildUrl(baseUrl, "/api/agent/heartbeat"),
            deviceToken,
            request,
            ct);
    }

    public Task<SyncBatchResponse> SyncUsageAsync(
        string baseUrl,
        string deviceToken,
        UsageSyncRequest request,
        CancellationToken ct = default)
    {
        return SendAsync<SyncBatchResponse>(
            HttpMethod.Post,
            BuildUrl(baseUrl, "/api/agent/usage/sync"),
            deviceToken,
            request,
            ct);
    }

    public Task<SyncBatchResponse> SyncIdleAsync(
        string baseUrl,
        string deviceToken,
        IdleSyncRequest request,
        CancellationToken ct = default)
    {
        return SendAsync<SyncBatchResponse>(
            HttpMethod.Post,
            BuildUrl(baseUrl, "/api/agent/idle/sync"),
            deviceToken,
            request,
            ct);
    }

    public Task<SyncBatchResponse> SyncLocationAsync(
        string baseUrl,
        string deviceToken,
        LocationSyncRequest request,
        CancellationToken ct = default)
    {
        return SendAsync<SyncBatchResponse>(
            HttpMethod.Post,
            BuildUrl(baseUrl, "/api/agent/location/sync"),
            deviceToken,
            request,
            ct);
    }

    public async Task UnpairAsync(
        string baseUrl,
        string deviceToken,
        CancellationToken ct = default)
    {
        await SendAsync<object>(
            HttpMethod.Post,
            BuildUrl(baseUrl, "/api/agent/unpair"),
            deviceToken,
            new { },
            ct);
    }

    private async Task<T> SendAsync<T>(
        HttpMethod method,
        string url,
        string? deviceToken,
        object payload,
        CancellationToken ct)
    {
        var currentUrl = NormalizeInitialUrl(url);
        HttpResponseMessage? response = null;

        try
        {
            for (int redirectCount = 0; redirectCount < 4; redirectCount++)
            {
                using var message = new HttpRequestMessage(method, currentUrl);
                message.Content = JsonContent.Create(payload);
                if (!string.IsNullOrWhiteSpace(deviceToken))
                {
                    message.Headers.Authorization = new AuthenticationHeaderValue("Bearer", deviceToken);
                    message.Headers.Add("X-Device-Token", deviceToken);
                }

                response?.Dispose();
                response = await _httpClient.SendAsync(message, ct);

                if (!IsRedirectStatus(response.StatusCode) || response.Headers.Location is null)
                {
                    break;
                }

                var nextUri = response.Headers.Location.IsAbsoluteUri
                    ? response.Headers.Location
                    : new Uri(new Uri(currentUrl), response.Headers.Location);

                if (!IsSafeRedirect(new Uri(currentUrl), nextUri))
                {
                    break;
                }

                currentUrl = nextUri.ToString();
            }

            var envelope = await response!.Content.ReadFromJsonAsync<ApiEnvelope<T>>(JsonOptions, ct);

            if (!response.IsSuccessStatusCode || envelope is null || !envelope.Ok)
            {
                var code = envelope?.Error?.Code ?? "HTTP_ERROR";
                var msg = envelope?.Error?.Message ?? $"Request failed with status {(int)response.StatusCode}.";
                throw new FamilyWatchApiException(response.StatusCode, code, msg);
            }

            return envelope.Data!;
        }
        finally
        {
            response?.Dispose();
        }
    }

    private static bool IsRedirectStatus(HttpStatusCode statusCode)
    {
        int code = (int)statusCode;
        return code is 301 or 302 or 303 or 307 or 308;
    }

    private static bool IsSafeRedirect(Uri from, Uri to)
    {
        if (from.Scheme.Equals("https", StringComparison.OrdinalIgnoreCase) &&
            to.Scheme.Equals("http", StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        static string StripWww(string host) =>
            host.StartsWith("www.", StringComparison.OrdinalIgnoreCase) ? host[4..] : host;

        return string.Equals(StripWww(from.Host), StripWww(to.Host), StringComparison.OrdinalIgnoreCase);
    }

    private static string NormalizeInitialUrl(string url)
    {
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri))
        {
            return url;
        }

        if (uri.Scheme.Equals("http", StringComparison.OrdinalIgnoreCase) &&
            !uri.IsLoopback &&
            !IsPrivateLanHost(uri.Host))
        {
            var builder = new UriBuilder(uri) { Scheme = "https", Port = -1 };
            return builder.Uri.ToString();
        }

        return url;
    }

    private static bool IsPrivateLanHost(string host)
    {
        if (host.Equals("localhost", StringComparison.OrdinalIgnoreCase)) return true;
        if (!IPAddress.TryParse(host, out var ip)) return false;
        var bytes = ip.GetAddressBytes();
        if (bytes.Length != 4) return false;
        return bytes[0] == 10 ||
               (bytes[0] == 192 && bytes[1] == 168) ||
               (bytes[0] == 172 && bytes[1] >= 16 && bytes[1] <= 31);
    }

    private static string BuildUrl(string baseUrl, string path)
    {
        return $"{baseUrl.TrimEnd('/')}{path}";
    }
}
