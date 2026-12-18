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
        _httpClient = httpClient ?? new HttpClient { Timeout = TimeSpan.FromSeconds(15) };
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
        using var message = new HttpRequestMessage(method, url);
        message.Content = JsonContent.Create(payload);
        if (!string.IsNullOrWhiteSpace(deviceToken))
        {
            message.Headers.Authorization = new AuthenticationHeaderValue("Bearer", deviceToken);
        }

        using var response = await _httpClient.SendAsync(message, ct);
        var envelope = await response.Content.ReadFromJsonAsync<ApiEnvelope<T>>(JsonOptions, ct);

        if (!response.IsSuccessStatusCode || envelope is null || !envelope.Ok)
        {
            var code = envelope?.Error?.Code ?? "HTTP_ERROR";
            var msg = envelope?.Error?.Message ?? $"Request failed with status {(int)response.StatusCode}.";
            throw new FamilyWatchApiException(response.StatusCode, code, msg);
        }

        return envelope.Data!;
    }

    private static string BuildUrl(string baseUrl, string path)
    {
        return $"{baseUrl.TrimEnd('/')}{path}";
    }
}
