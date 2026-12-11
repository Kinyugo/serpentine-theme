namespace Linkcheck;

public enum LinkStatus
{
    Ok,
    Redirect,
    Broken,
    Error,
}

/// <summary>The outcome for one URL; no code when nothing answered.</summary>
public record Response(string Url, int? Code, LinkStatus Status)
{
    public bool Failed => Status is LinkStatus.Broken or LinkStatus.Error;
}

/// <summary>Anything that can check one link.</summary>
public interface IProber
{
    Task<Response> HeadAsync(string url, CancellationToken cancel = default);
}

/// <summary>Checks links over HTTP, at most <c>limit</c> at a time.</summary>
public sealed class Fetcher(int limit) : IProber, IDisposable
{
    public static readonly TimeSpan Timeout = TimeSpan.FromSeconds(10);

    private readonly HttpClient _client = new() { Timeout = Timeout };
    private readonly SemaphoreSlim _slots = new(limit);

    public async Task<Response> HeadAsync(
        string url, CancellationToken cancel = default)
    {
        await _slots.WaitAsync(cancel);

        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Head, url);
            using var reply = await _client.SendAsync(request, cancel);

            var code = (int)reply.StatusCode;
            return new Response(url, code, Classify(code));
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException)
        {
            return new Response(url, null, LinkStatus.Error);
        }
        finally
        {
            _slots.Release();
        }
    }

    private static LinkStatus Classify(int code) => code switch
    {
        < 300 => LinkStatus.Ok,
        < 400 => LinkStatus.Redirect,
        _ => LinkStatus.Broken,
    };

    public void Dispose()
    {
        _client.Dispose();
        _slots.Dispose();
    }
}
