using Microsoft.Win32;
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;

namespace Master115PotPlayer
{
    internal sealed class AuthCookie
    {
        public string name { get; set; }
        public string value { get; set; }
    }

    internal sealed class ProtocolMetadata
    {
        public int version { get; set; }
        public string userAgent { get; set; }
        public AuthCookie authCookie { get; set; }
    }

    internal sealed class PlaybackRequest
    {
        public Uri VideoUri { get; private set; }
        public string UserAgent { get; private set; }
        public AuthCookie AuthCookie { get; private set; }
        public bool UsesProxy { get; private set; }

        private PlaybackRequest() { }

        internal static PlaybackRequest CreateForTest(Uri videoUri, string userAgent, AuthCookie authCookie)
        {
            return new PlaybackRequest
            {
                VideoUri = videoUri,
                UserAgent = userAgent,
                AuthCookie = authCookie,
                UsesProxy = true
            };
        }

        public static PlaybackRequest Parse(string protocolUrl)
        {
            if (String.IsNullOrWhiteSpace(protocolUrl) || protocolUrl.Length > 16384)
                throw new InvalidOperationException("The playback request is invalid or too long.");

            Uri protocolUri;
            if (!Uri.TryCreate(protocolUrl, UriKind.Absolute, out protocolUri)
                || !String.Equals(protocolUri.Scheme, "master115-potplayer", StringComparison.OrdinalIgnoreCase)
                || !String.Equals(protocolUri.Host, "play", StringComparison.OrdinalIgnoreCase))
                throw new InvalidOperationException("The playback request is not supported.");

            Dictionary<string, string> query = ParseQuery(protocolUri.Query);
            string encodedUrl;
            if (!query.TryGetValue("url", out encodedUrl))
                throw new InvalidOperationException("The playback request is missing the video address.");

            string videoText = DecodeBase64Url(encodedUrl, 8192);
            Uri videoUri;
            if (!Uri.TryCreate(videoText, UriKind.Absolute, out videoUri)
                || (videoUri.Scheme != Uri.UriSchemeHttp && videoUri.Scheme != Uri.UriSchemeHttps)
                || videoUri.AbsoluteUri.Length > 8192)
                throw new InvalidOperationException("The video address is invalid.");

            string encodedMetadata;
            if (!query.TryGetValue("meta", out encodedMetadata))
            {
                return new PlaybackRequest
                {
                    VideoUri = videoUri,
                    UsesProxy = false
                };
            }

            string metadataText = DecodeBase64Url(encodedMetadata, 4096);
            ProtocolMetadata metadata;
            try
            {
                metadata = new JavaScriptSerializer().Deserialize<ProtocolMetadata>(metadataText);
            }
            catch
            {
                throw new InvalidOperationException("The playback metadata is invalid.");
            }

            if (metadata == null || metadata.version != 2)
                throw new InvalidOperationException("The playback metadata version is not supported.");
            ValidateHeaderValue(metadata.userAgent, 1024, "User-Agent");

            if (metadata.authCookie != null)
            {
                if (String.IsNullOrEmpty(metadata.authCookie.name)
                    || metadata.authCookie.name.Length > 128
                    || !Regex.IsMatch(metadata.authCookie.name, "^[!#$%&'*+\\-.^_`|~0-9A-Za-z]+$"))
                    throw new InvalidOperationException("The authentication Cookie is invalid.");
                ValidateHeaderValue(metadata.authCookie.value, 2048, "authentication Cookie");
                if (metadata.authCookie.value.IndexOf(';') >= 0)
                    throw new InvalidOperationException("The authentication Cookie is invalid.");
                if (videoUri.Scheme != Uri.UriSchemeHttps)
                    throw new InvalidOperationException("Authenticated playback requires HTTPS.");
            }

            return new PlaybackRequest
            {
                VideoUri = videoUri,
                UserAgent = metadata.userAgent,
                AuthCookie = metadata.authCookie,
                UsesProxy = true
            };
        }

        private static Dictionary<string, string> ParseQuery(string queryText)
        {
            Dictionary<string, string> values = new Dictionary<string, string>(StringComparer.Ordinal);
            string trimmed = queryText == null ? String.Empty : queryText.TrimStart('?');
            if (trimmed.Length == 0)
                return values;
            foreach (string part in trimmed.Split('&'))
            {
                string[] pair = part.Split(new[] { '=' }, 2);
                if (pair.Length != 2)
                    throw new InvalidOperationException("The playback request query is invalid.");
                string key = Uri.UnescapeDataString(pair[0]);
                string value = Uri.UnescapeDataString(pair[1]);
                if ((key != "url" && key != "meta") || values.ContainsKey(key))
                    throw new InvalidOperationException("The playback request query is invalid.");
                values.Add(key, value);
            }
            return values;
        }

        private static string DecodeBase64Url(string value, int maxDecodedLength)
        {
            if (String.IsNullOrEmpty(value)
                || value.Length > maxDecodedLength * 2
                || !Regex.IsMatch(value, "^[A-Za-z0-9_-]+$"))
                throw new InvalidOperationException("The playback payload is invalid.");

            string base64 = value.Replace('-', '+').Replace('_', '/');
            switch (base64.Length % 4)
            {
                case 0: break;
                case 2: base64 += "=="; break;
                case 3: base64 += "="; break;
                default: throw new InvalidOperationException("The playback payload is invalid.");
            }

            try
            {
                string decoded = new UTF8Encoding(false, true).GetString(Convert.FromBase64String(base64));
                if (decoded.Length > maxDecodedLength)
                    throw new InvalidOperationException("The playback payload is too long.");
                return decoded;
            }
            catch (FormatException)
            {
                throw new InvalidOperationException("The playback payload is invalid.");
            }
            catch (DecoderFallbackException)
            {
                throw new InvalidOperationException("The playback payload is invalid.");
            }
        }

        private static void ValidateHeaderValue(string value, int maxLength, string label)
        {
            if (String.IsNullOrEmpty(value) || value.Length > maxLength)
                throw new InvalidOperationException("The " + label + " is invalid.");
            foreach (char character in value)
            {
                if (character < 0x20 || character > 0x7E)
                    throw new InvalidOperationException("The " + label + " is invalid.");
            }
        }
    }

    internal sealed class ClientRequest
    {
        public string Method { get; private set; }
        public string Path { get; private set; }
        public string Host { get; private set; }
        public string Range { get; private set; }
        public string IfRange { get; private set; }

        public static ClientRequest Read(NetworkStream stream)
        {
            byte[] buffer = new byte[16384];
            int used = 0;
            while (used < buffer.Length)
            {
                int read = stream.Read(buffer, used, buffer.Length - used);
                if (read <= 0)
                    throw new InvalidOperationException("The local player request ended unexpectedly.");
                used += read;
                if (FindHeaderEnd(buffer, used) >= 0)
                    break;
            }
            if (FindHeaderEnd(buffer, used) < 0)
                throw new InvalidOperationException("The local player request headers are too large.");

            string headerText;
            try
            {
                headerText = new UTF8Encoding(false, true).GetString(buffer, 0, FindHeaderEnd(buffer, used));
            }
            catch (DecoderFallbackException)
            {
                throw new InvalidOperationException("The local player request is invalid.");
            }

            string[] lines = headerText.Split(new[] { "\r\n" }, StringSplitOptions.None);
            string[] requestLine = lines[0].Split(' ');
            if (requestLine.Length != 3 || (requestLine[2] != "HTTP/1.1" && requestLine[2] != "HTTP/1.0"))
                throw new InvalidOperationException("The local player request line is invalid.");

            Dictionary<string, string> headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            for (int index = 1; index < lines.Length; index++)
            {
                if (lines[index].Length == 0)
                    continue;
                int separator = lines[index].IndexOf(':');
                if (separator <= 0)
                    throw new InvalidOperationException("The local player request headers are invalid.");
                string name = lines[index].Substring(0, separator).Trim();
                string value = lines[index].Substring(separator + 1).Trim();
                if (headers.ContainsKey(name))
                    throw new InvalidOperationException("Duplicate local player request headers are not allowed.");
                headers.Add(name, value);
            }

            string host;
            headers.TryGetValue("Host", out host);
            string range;
            headers.TryGetValue("Range", out range);
            string ifRange;
            headers.TryGetValue("If-Range", out ifRange);
            ValidateForwardedHeader(range, 128);
            ValidateForwardedHeader(ifRange, 512);

            return new ClientRequest
            {
                Method = requestLine[0],
                Path = requestLine[1],
                Host = host,
                Range = range,
                IfRange = ifRange
            };
        }

        private static int FindHeaderEnd(byte[] buffer, int length)
        {
            for (int index = 3; index < length; index++)
            {
                if (buffer[index - 3] == 13 && buffer[index - 2] == 10
                    && buffer[index - 1] == 13 && buffer[index] == 10)
                    return index + 1;
            }
            return -1;
        }

        private static void ValidateForwardedHeader(string value, int maxLength)
        {
            if (value == null)
                return;
            if (value.Length == 0 || value.Length > maxLength || value.IndexOf('\r') >= 0 || value.IndexOf('\n') >= 0)
                throw new InvalidOperationException("The local player request headers are invalid.");
        }
    }

    internal sealed class UpstreamResult : IDisposable
    {
        public HttpWebResponse Response { get; private set; }
        public Uri FinalUri { get; private set; }

        public UpstreamResult(HttpWebResponse response, Uri finalUri)
        {
            Response = response;
            FinalUri = finalUri;
        }

        public void Dispose()
        {
            if (Response != null)
                Response.Dispose();
        }
    }

    internal sealed class ProxyServer : IDisposable
    {
        private const int MaxRedirects = 5;
        private readonly PlaybackRequest _playback;
        private readonly bool _allowPrivateUpstream;
        private readonly TimeSpan _idleTimeout;
        private readonly TimeSpan _maximumLifetime;
        private readonly int _requestTimeoutMilliseconds;
        private readonly SemaphoreSlim _connectionSlots = new SemaphoreSlim(8, 8);
        private readonly object _stateLock = new object();
        private readonly string _token;
        private TcpListener _listener;
        private System.Threading.Timer _lifetimeTimer;
        private DateTime _startedUtc;
        private DateTime _lastActivityUtc;
        private DateTime? _playerExitedUtc;
        private int _activeRequests;
        private bool _hasServedRequest;
        private bool _playerExitCanEndSession;
        private bool _stopping;

        public int Port { get; private set; }
        public string LocalUrl { get { return "http://127.0.0.1:" + Port.ToString(CultureInfo.InvariantCulture) + "/" + _token + "/video"; } }

        public ProxyServer(PlaybackRequest playback, bool allowPrivateUpstream, TimeSpan idleTimeout, TimeSpan maximumLifetime, int requestTimeoutMilliseconds)
        {
            _playback = playback;
            _allowPrivateUpstream = allowPrivateUpstream;
            _idleTimeout = idleTimeout;
            _maximumLifetime = maximumLifetime;
            _requestTimeoutMilliseconds = requestTimeoutMilliseconds;
            _token = CreateToken();
        }

        public void Start()
        {
            ValidateUpstreamUri(_playback.VideoUri, _allowPrivateUpstream);
            ProbeUpstream();
            _listener = new TcpListener(IPAddress.Loopback, 0);
            _listener.Start(16);
            Port = ((IPEndPoint)_listener.LocalEndpoint).Port;
            _startedUtc = DateTime.UtcNow;
            _lastActivityUtc = _startedUtc;
            _lifetimeTimer = new System.Threading.Timer(CheckLifetime, null, 5000, 5000);
        }

        public void Run()
        {
            while (true)
            {
                TcpClient client;
                try
                {
                    client = _listener.AcceptTcpClient();
                }
                catch (SocketException)
                {
                    if (_stopping)
                        break;
                    throw;
                }
                catch (ObjectDisposedException)
                {
                    break;
                }

                if (!_connectionSlots.Wait(0))
                {
                    using (client)
                        WriteError(client.GetStream(), 503, "Service Unavailable");
                    continue;
                }

                lock (_stateLock)
                {
                    _activeRequests++;
                    _hasServedRequest = true;
                    _lastActivityUtc = DateTime.UtcNow;
                }
                Task.Factory.StartNew(
                    delegate { HandleClient(client); },
                    CancellationToken.None,
                    TaskCreationOptions.DenyChildAttach,
                    TaskScheduler.Default);
            }

            DateTime waitUntil = DateTime.UtcNow.AddSeconds(10);
            while (DateTime.UtcNow < waitUntil)
            {
                lock (_stateLock)
                {
                    if (_activeRequests == 0)
                        break;
                }
                Thread.Sleep(100);
            }
        }

        public void NotifyPlayerExited()
        {
            lock (_stateLock)
            {
                DateTime now = DateTime.UtcNow;
                _playerExitedUtc = now;
                _playerExitCanEndSession = now - _startedUtc >= TimeSpan.FromSeconds(10);
            }
        }

        public void Stop()
        {
            lock (_stateLock)
            {
                if (_stopping)
                    return;
                _stopping = true;
            }
            if (_listener != null)
                _listener.Stop();
        }

        private void HandleClient(TcpClient client)
        {
            try
            {
                using (client)
                {
                    client.ReceiveTimeout = 10000;
                    client.SendTimeout = 30000;
                    using (NetworkStream stream = client.GetStream())
                    {
                        ClientRequest request;
                        try
                        {
                            request = ClientRequest.Read(stream);
                            ValidateClientRequest(request);
                        }
                        catch
                        {
                            WriteError(stream, 400, "Bad Request");
                            return;
                        }
                        ProxyRequest(stream, request);
                    }
                }
            }
            catch
            {
                // Client disconnects and upstream failures are intentionally not logged.
            }
            finally
            {
                lock (_stateLock)
                {
                    _activeRequests--;
                    _lastActivityUtc = DateTime.UtcNow;
                }
                _connectionSlots.Release();
            }
        }

        private void ValidateClientRequest(ClientRequest request)
        {
            if (request.Method != "GET" && request.Method != "HEAD")
                throw new InvalidOperationException("Unsupported local method.");
            if (request.Path != "/" + _token + "/video")
                throw new InvalidOperationException("Invalid local path.");
            string expectedHost = "127.0.0.1:" + Port.ToString(CultureInfo.InvariantCulture);
            if (!String.Equals(request.Host, expectedHost, StringComparison.OrdinalIgnoreCase))
                throw new InvalidOperationException("Invalid local Host header.");
            if (request.Range != null && !Regex.IsMatch(request.Range, "^bytes=(?:[0-9]+-[0-9]*|-[0-9]+)$"))
                throw new InvalidOperationException("Only one byte range is supported.");
        }

        private void ProbeUpstream()
        {
            using (UpstreamResult result = OpenUpstream("GET", "bytes=0-0", null))
            {
                int status = (int)result.Response.StatusCode;
                if (status != 200 && status != 206)
                    throw new InvalidOperationException("The 115 video address was rejected or has expired. Open it again from the file list.");
            }
        }

        private void ProxyRequest(NetworkStream clientStream, ClientRequest request)
        {
            UpstreamResult result = null;
            try
            {
                result = OpenUpstream(request.Method, request.Range, request.IfRange);
                int status = (int)result.Response.StatusCode;
                if (status != 200 && status != 206)
                {
                    WriteUpstreamError(clientStream, result.Response, request.Method == "HEAD");
                    return;
                }
                WriteResponseHeaders(clientStream, result.Response);
                if (request.Method == "HEAD")
                    return;
                using (Stream upstream = result.Response.GetResponseStream())
                {
                    byte[] buffer = new byte[65536];
                    while (true)
                    {
                        int read = upstream.Read(buffer, 0, buffer.Length);
                        if (read <= 0)
                            break;
                        clientStream.Write(buffer, 0, read);
                    }
                }
            }
            catch (WebException exception)
            {
                HttpWebResponse response = exception.Response as HttpWebResponse;
                if (response != null)
                {
                    using (response)
                        WriteUpstreamError(clientStream, response, request.Method == "HEAD");
                }
                else
                {
                    WriteError(clientStream, 502, "Bad Gateway");
                }
            }
            catch
            {
                WriteError(clientStream, 502, "Bad Gateway");
            }
            finally
            {
                if (result != null)
                    result.Dispose();
            }
        }

        private UpstreamResult OpenUpstream(string method, string range, string ifRange)
        {
            Uri current = _playback.VideoUri;
            Uri previous = null;
            for (int redirect = 0; redirect <= MaxRedirects; redirect++)
            {
                ValidateUpstreamUri(current, _allowPrivateUpstream);
                bool includeCookie = _playback.AuthCookie != null
                    && (previous == null || SameOrigin(previous, current) || (IsAllowed115Host(previous.Host) && IsAllowed115Host(current.Host)));
                HttpWebRequest request = CreateUpstreamRequest(current, method, range, ifRange, includeCookie);
                HttpWebResponse response;
                try
                {
                    response = (HttpWebResponse)request.GetResponse();
                }
                catch (WebException exception)
                {
                    response = exception.Response as HttpWebResponse;
                    if (response == null)
                        throw;
                }

                int status = (int)response.StatusCode;
                if (status < 300 || status >= 400)
                    return new UpstreamResult(response, current);
                string location = response.Headers[HttpResponseHeader.Location];
                response.Dispose();
                if (String.IsNullOrEmpty(location) || redirect == MaxRedirects)
                    throw new InvalidOperationException("The video address redirected unexpectedly.");
                Uri next = new Uri(current, location);
                if (current.Scheme == Uri.UriSchemeHttps && next.Scheme != Uri.UriSchemeHttps)
                    throw new InvalidOperationException("An insecure video redirect was rejected.");
                previous = current;
                current = next;
            }
            throw new InvalidOperationException("Too many video redirects.");
        }

        private HttpWebRequest CreateUpstreamRequest(Uri uri, string method, string range, string ifRange, bool includeCookie)
        {
            HttpWebRequest request = (HttpWebRequest)WebRequest.Create(uri);
            request.Method = method;
            request.AllowAutoRedirect = false;
            request.AutomaticDecompression = DecompressionMethods.None;
            request.KeepAlive = false;
            request.Pipelined = false;
            request.ProtocolVersion = HttpVersion.Version11;
            request.Timeout = _requestTimeoutMilliseconds;
            request.ReadWriteTimeout = Math.Max(_requestTimeoutMilliseconds, 30000);
            request.UserAgent = _playback.UserAgent;
            request.Headers[HttpRequestHeader.AcceptEncoding] = "identity";
            if (includeCookie)
            {
                request.CookieContainer = new CookieContainer();
                request.CookieContainer.SetCookies(uri, _playback.AuthCookie.name + "=" + _playback.AuthCookie.value);
            }
            if (range != null)
                ApplyRange(request, range);
            if (ifRange != null)
                request.Headers["If-Range"] = ifRange;
            return request;
        }

        private static void ApplyRange(HttpWebRequest request, string range)
        {
            Match match = Regex.Match(range, "^bytes=([0-9]*)-([0-9]*)$");
            if (!match.Success || (match.Groups[1].Value.Length == 0 && match.Groups[2].Value.Length == 0))
                throw new InvalidOperationException("The byte range is invalid.");
            if (match.Groups[1].Value.Length == 0)
            {
                long suffix = ParseNonNegativeInt64(match.Groups[2].Value);
                request.AddRange(-suffix);
            }
            else if (match.Groups[2].Value.Length == 0)
            {
                request.AddRange(ParseNonNegativeInt64(match.Groups[1].Value));
            }
            else
            {
                long start = ParseNonNegativeInt64(match.Groups[1].Value);
                long end = ParseNonNegativeInt64(match.Groups[2].Value);
                if (end < start)
                    throw new InvalidOperationException("The byte range is invalid.");
                request.AddRange(start, end);
            }
        }

        private static long ParseNonNegativeInt64(string value)
        {
            long result;
            if (!Int64.TryParse(value, NumberStyles.None, CultureInfo.InvariantCulture, out result) || result < 0)
                throw new InvalidOperationException("The byte range is invalid.");
            return result;
        }

        private static void WriteResponseHeaders(NetworkStream stream, HttpWebResponse response)
        {
            StringBuilder headers = new StringBuilder();
            headers.Append("HTTP/1.1 ").Append((int)response.StatusCode).Append(' ').Append(SafeReason(response.StatusDescription)).Append("\r\n");
            AppendHeader(headers, "Content-Type", response.ContentType);
            if (response.ContentLength >= 0)
                AppendHeader(headers, "Content-Length", response.ContentLength.ToString(CultureInfo.InvariantCulture));
            AppendHeader(headers, "Content-Range", response.Headers[HttpResponseHeader.ContentRange]);
            AppendHeader(headers, "Accept-Ranges", response.Headers["Accept-Ranges"]);
            AppendHeader(headers, "ETag", response.Headers[HttpResponseHeader.ETag]);
            AppendHeader(headers, "Last-Modified", response.Headers[HttpResponseHeader.LastModified]);
            headers.Append("Connection: close\r\n\r\n");
            WriteAscii(stream, headers.ToString());
        }

        private static void WriteUpstreamError(NetworkStream stream, HttpWebResponse response, bool headOnly)
        {
            int status = (int)response.StatusCode;
            if (status != 401 && status != 403 && status != 404 && status != 416)
                status = 502;
            string reason = status == 416 ? "Range Not Satisfiable" : status == 502 ? "Bad Gateway" : "Upstream Rejected";
            byte[] body = Encoding.UTF8.GetBytes("The 115 video address was rejected or has expired.\n");
            StringBuilder headers = new StringBuilder();
            headers.Append("HTTP/1.1 ").Append(status).Append(' ').Append(reason).Append("\r\n");
            headers.Append("Content-Type: text/plain; charset=utf-8\r\n");
            AppendHeader(headers, "Content-Range", response.Headers[HttpResponseHeader.ContentRange]);
            headers.Append("Content-Length: ").Append(headOnly ? 0 : body.Length).Append("\r\nConnection: close\r\n\r\n");
            WriteAscii(stream, headers.ToString());
            if (!headOnly)
                stream.Write(body, 0, body.Length);
        }

        private static void WriteError(NetworkStream stream, int status, string reason)
        {
            byte[] body = Encoding.UTF8.GetBytes(reason + "\n");
            WriteAscii(stream,
                "HTTP/1.1 " + status.ToString(CultureInfo.InvariantCulture) + " " + reason + "\r\n"
                + "Content-Type: text/plain; charset=utf-8\r\n"
                + "Content-Length: " + body.Length.ToString(CultureInfo.InvariantCulture) + "\r\n"
                + "Connection: close\r\n\r\n");
            stream.Write(body, 0, body.Length);
        }

        private static void AppendHeader(StringBuilder output, string name, string value)
        {
            if (String.IsNullOrEmpty(value) || value.IndexOf('\r') >= 0 || value.IndexOf('\n') >= 0)
                return;
            output.Append(name).Append(": ").Append(value).Append("\r\n");
        }

        private static string SafeReason(string value)
        {
            if (String.IsNullOrEmpty(value) || value.IndexOf('\r') >= 0 || value.IndexOf('\n') >= 0)
                return "OK";
            return value;
        }

        private static void WriteAscii(Stream stream, string value)
        {
            byte[] bytes = Encoding.ASCII.GetBytes(value);
            stream.Write(bytes, 0, bytes.Length);
        }

        private void CheckLifetime(object state)
        {
            bool shouldStop;
            lock (_stateLock)
            {
                DateTime now = DateTime.UtcNow;
                bool unusedPlayerExited = _playerExitedUtc.HasValue
                    && !_hasServedRequest
                    && now - _playerExitedUtc.Value >= TimeSpan.FromSeconds(30);
                bool confirmedPlayerExited = _playerExitedUtc.HasValue
                    && _playerExitCanEndSession
                    && _activeRequests == 0
                    && now - _playerExitedUtc.Value >= TimeSpan.FromSeconds(5);
                shouldStop = now - _startedUtc >= _maximumLifetime
                    || unusedPlayerExited
                    || confirmedPlayerExited
                    || (_activeRequests == 0 && now - _lastActivityUtc >= _idleTimeout);
            }
            if (shouldStop)
                Stop();
        }

        public void Dispose()
        {
            Stop();
            if (_lifetimeTimer != null)
                _lifetimeTimer.Dispose();
            _connectionSlots.Dispose();
        }

        internal static void ValidateUpstreamUri(Uri uri, bool allowPrivate)
        {
            if (uri == null || !uri.IsAbsoluteUri
                || (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps)
                || !String.IsNullOrEmpty(uri.UserInfo)
                || uri.IsDefaultPort == false && (uri.Port <= 0 || uri.Port > 65535))
                throw new InvalidOperationException("The upstream video address is invalid.");
            if (!allowPrivate && !IsAllowed115Host(uri.Host))
                throw new InvalidOperationException("The video host is not an allowed 115 CDN host.");
            IPAddress[] addresses = Dns.GetHostAddresses(uri.DnsSafeHost);
            if (addresses.Length == 0)
                throw new InvalidOperationException("The video host could not be resolved.");
            if (!allowPrivate)
            {
                foreach (IPAddress address in addresses)
                {
                    if (!IsPublicAddress(address))
                        throw new InvalidOperationException("A private upstream address was rejected.");
                }
            }
        }

        internal static bool IsAllowed115Host(string host)
        {
            string normalized = host.TrimEnd('.').ToLowerInvariant();
            string[] suffixes = { "115cdn.net", "115cdn.com", "115.com", "115vod.com" };
            foreach (string suffix in suffixes)
            {
                if (normalized == suffix || normalized.EndsWith("." + suffix, StringComparison.Ordinal))
                    return true;
            }
            return false;
        }

        private static bool SameOrigin(Uri left, Uri right)
        {
            return left.Scheme == right.Scheme
                && String.Equals(left.Host, right.Host, StringComparison.OrdinalIgnoreCase)
                && left.Port == right.Port;
        }

        internal static bool IsPublicAddress(IPAddress address)
        {
            if (address.IsIPv4MappedToIPv6)
                address = address.MapToIPv4();
            if (IPAddress.IsLoopback(address)
                || address.Equals(IPAddress.Any)
                || address.Equals(IPAddress.None)
                || address.Equals(IPAddress.IPv6Any)
                || address.Equals(IPAddress.IPv6None)
                || address.IsIPv6LinkLocal
                || address.IsIPv6Multicast
                || address.IsIPv6SiteLocal)
                return false;
            byte[] bytes = address.GetAddressBytes();
            if (address.AddressFamily == AddressFamily.InterNetwork)
            {
                return !(bytes[0] == 0
                    || bytes[0] == 10
                    || bytes[0] == 127
                    || (bytes[0] == 100 && bytes[1] >= 64 && bytes[1] <= 127)
                    || (bytes[0] == 169 && bytes[1] == 254)
                    || (bytes[0] == 172 && bytes[1] >= 16 && bytes[1] <= 31)
                    || (bytes[0] == 192 && bytes[1] == 0 && bytes[2] == 0)
                    || (bytes[0] == 192 && bytes[1] == 0 && bytes[2] == 2)
                    || (bytes[0] == 192 && bytes[1] == 88 && bytes[2] == 99)
                    || (bytes[0] == 192 && bytes[1] == 168)
                    || (bytes[0] == 198 && (bytes[1] == 18 || bytes[1] == 19))
                    || (bytes[0] == 198 && bytes[1] == 51 && bytes[2] == 100)
                    || (bytes[0] == 203 && bytes[1] == 0 && bytes[2] == 113)
                    || bytes[0] >= 224);
            }
            if (address.AddressFamily == AddressFamily.InterNetworkV6)
            {
                bool uniqueLocal = (bytes[0] & 0xFE) == 0xFC;
                bool documentation = bytes[0] == 0x20 && bytes[1] == 0x01 && bytes[2] == 0x0D && bytes[3] == 0xB8;
                return !uniqueLocal && !documentation;
            }
            return false;
        }

        private static string CreateToken()
        {
            byte[] bytes = new byte[16];
            using (RandomNumberGenerator random = RandomNumberGenerator.Create())
                random.GetBytes(bytes);
            return BitConverter.ToString(bytes).Replace("-", String.Empty).ToLowerInvariant();
        }
    }

    internal static class PlayerLauncher
    {
        public static string GetPlayerPath()
        {
            using (RegistryKey key = Registry.CurrentUser.OpenSubKey(@"Software\115Master\PotPlayerHandler"))
            {
                string path = key == null ? null : key.GetValue("PlayerPath") as string;
                string fileName = path == null ? null : Path.GetFileName(path);
                if (String.IsNullOrEmpty(path)
                    || !File.Exists(path)
                    || !Regex.IsMatch(fileName, "^PotPlayerMini(64)?\\.exe$", RegexOptions.IgnoreCase))
                    throw new InvalidOperationException("The configured PotPlayer executable was not found. Run Install.cmd again.");
                return Path.GetFullPath(path);
            }
        }

        public static Process Start(string playerPath, string mediaUrl)
        {
            ProcessStartInfo startInfo = new ProcessStartInfo
            {
                FileName = playerPath,
                Arguments = "\"" + mediaUrl.Replace("\"", "\\\"") + "\"",
                UseShellExecute = false,
                CreateNoWindow = true
            };
            Process process = Process.Start(startInfo);
            if (process == null)
                throw new InvalidOperationException("PotPlayer could not be started.");
            return process;
        }
    }

    internal sealed class FakeUpstream : IDisposable
    {
        private readonly TcpListener _listener;
        private readonly Thread _thread;
        private volatile bool _stopping;

        public Uri MediaUri { get; private set; }
        public Uri RedirectTarget { get; set; }
        public bool SawCookie { get; private set; }
        public bool RejectCredentials { get; set; }
        public int DelayMilliseconds { get; set; }

        public FakeUpstream(string path)
        {
            _listener = new TcpListener(IPAddress.Loopback, 0);
            _listener.Start(16);
            int port = ((IPEndPoint)_listener.LocalEndpoint).Port;
            MediaUri = new Uri("http://127.0.0.1:" + port.ToString(CultureInfo.InvariantCulture) + path);
            _thread = new Thread(Run);
            _thread.IsBackground = true;
            _thread.Start();
        }

        private void Run()
        {
            while (!_stopping)
            {
                try
                {
                    TcpClient client = _listener.AcceptTcpClient();
                    ThreadPool.QueueUserWorkItem(delegate
                    {
                        try { Handle(client); }
                        catch { client.Dispose(); }
                    });
                }
                catch (SocketException)
                {
                    if (!_stopping)
                        throw;
                }
                catch (ObjectDisposedException)
                {
                    break;
                }
            }
        }

        private void Handle(TcpClient client)
        {
            using (client)
            using (NetworkStream stream = client.GetStream())
            {
                stream.ReadTimeout = 5000;
                byte[] buffer = new byte[16384];
                int used = 0;
                while (used < buffer.Length)
                {
                    int read = stream.Read(buffer, used, buffer.Length - used);
                    if (read <= 0)
                        return;
                    used += read;
                    string current = Encoding.ASCII.GetString(buffer, 0, used);
                    if (current.IndexOf("\r\n\r\n", StringComparison.Ordinal) >= 0)
                        break;
                }
                string requestText = Encoding.ASCII.GetString(buffer, 0, used);
                string[] lines = requestText.Split(new[] { "\r\n" }, StringSplitOptions.None);
                string[] requestLine = lines[0].Split(' ');
                string method = requestLine[0];
                string path = requestLine[1];
                string range = null;
                string userAgent = null;
                string cookie = null;
                for (int index = 1; index < lines.Length; index++)
                {
                    int separator = lines[index].IndexOf(':');
                    if (separator <= 0)
                        continue;
                    string name = lines[index].Substring(0, separator).Trim();
                    string value = lines[index].Substring(separator + 1).Trim();
                    if (name.Equals("Range", StringComparison.OrdinalIgnoreCase)) range = value;
                    if (name.Equals("User-Agent", StringComparison.OrdinalIgnoreCase)) userAgent = value;
                    if (name.Equals("Cookie", StringComparison.OrdinalIgnoreCase)) cookie = value;
                }
                if (!String.IsNullOrEmpty(cookie))
                    SawCookie = true;
                if (DelayMilliseconds > 0)
                    Thread.Sleep(DelayMilliseconds);

                if (RedirectTarget != null && path == MediaUri.AbsolutePath)
                {
                    Write(stream, 302, "Found", new Dictionary<string, string> { { "Location", RedirectTarget.AbsoluteUri } }, new byte[0], method == "HEAD");
                    return;
                }

                bool validCredentials = userAgent == "SelfTest-UA"
                    && (RejectCredentials || String.Equals(cookie, "SelfTestAuth=secret", StringComparison.Ordinal));
                if (!validCredentials || RejectCredentials)
                {
                    Write(stream, 403, "Forbidden", null, Encoding.ASCII.GetBytes("forbidden"), method == "HEAD");
                    return;
                }

                byte[] content = Encoding.ASCII.GetBytes("ABCDEFGHIJ");
                if (range == "bytes=0-0")
                {
                    Write(stream, 206, "Partial Content", new Dictionary<string, string> { { "Content-Range", "bytes 0-0/10" }, { "Accept-Ranges", "bytes" }, { "ETag", "\"self-test\"" } }, new[] { content[0] }, method == "HEAD");
                    return;
                }
                if (range == "bytes=2-4")
                {
                    Write(stream, 206, "Partial Content", new Dictionary<string, string> { { "Content-Range", "bytes 2-4/10" }, { "Accept-Ranges", "bytes" } }, new[] { content[2], content[3], content[4] }, method == "HEAD");
                    return;
                }
                if (range == "bytes=5-7")
                {
                    Write(stream, 206, "Partial Content", new Dictionary<string, string> { { "Content-Range", "bytes 5-7/10" }, { "Accept-Ranges", "bytes" } }, new[] { content[5], content[6], content[7] }, method == "HEAD");
                    return;
                }
                if (range == "bytes=999-")
                {
                    Write(stream, 416, "Range Not Satisfiable", new Dictionary<string, string> { { "Content-Range", "bytes */10" } }, new byte[0], method == "HEAD");
                    return;
                }
                Write(stream, 200, "OK", new Dictionary<string, string> { { "Accept-Ranges", "bytes" }, { "Last-Modified", "Wed, 01 Jan 2025 00:00:00 GMT" } }, content, method == "HEAD");
            }
        }

        private static void Write(NetworkStream stream, int status, string reason, IDictionary<string, string> extraHeaders, byte[] body, bool headOnly)
        {
            StringBuilder response = new StringBuilder();
            response.Append("HTTP/1.1 ").Append(status).Append(' ').Append(reason).Append("\r\n");
            response.Append("Content-Type: video/mp4\r\n");
            response.Append("Content-Length: ").Append(body.Length).Append("\r\n");
            if (extraHeaders != null)
            {
                foreach (KeyValuePair<string, string> header in extraHeaders)
                    response.Append(header.Key).Append(": ").Append(header.Value).Append("\r\n");
            }
            response.Append("Connection: close\r\n\r\n");
            byte[] headers = Encoding.ASCII.GetBytes(response.ToString());
            stream.Write(headers, 0, headers.Length);
            if (!headOnly && body.Length > 0)
                stream.Write(body, 0, body.Length);
        }

        public void Dispose()
        {
            _stopping = true;
            _listener.Stop();
            _thread.Join(2000);
        }
    }

    internal static class SelfTest
    {
        public static int Run()
        {
            try
            {
                // The listener, clients, proxy and fake upstream block on each other.
                // Let both Range requests run without waiting for thread pool growth.
                int workers, completionPorts;
                ThreadPool.GetMinThreads(out workers, out completionPorts);
                if (!ThreadPool.SetMinThreads(Math.Max(workers, 8), completionPorts))
                    throw new InvalidOperationException("Could not reserve self-test worker threads.");

                TestSecurityValidation();
                TestProtocolCompatibility();
                TestProxyFramingAndRanges();
                TestRejectedCredentials();
                TestUpstreamTimeout();
                TestCrossOriginCookieStripping();
                Console.WriteLine("PotPlayer proxy self-test passed.");
                return 0;
            }
            catch (Exception exception)
            {
                Console.Error.WriteLine("PotPlayer proxy self-test failed: " + exception.Message);
                return 1;
            }
        }

        private static void TestSecurityValidation()
        {
            if (!ProxyServer.IsAllowed115Host("cdnfhnfile.115cdn.net")
                || ProxyServer.IsAllowed115Host("115cdn.net.example.com")
                || ProxyServer.IsPublicAddress(IPAddress.Loopback)
                || ProxyServer.IsPublicAddress(IPAddress.Parse("192.168.1.1")))
                throw new InvalidOperationException("Security validation failed.");
            bool rejected = false;
            try
            {
                ProxyServer.ValidateUpstreamUri(new Uri("http://127.0.0.1/video"), false);
            }
            catch (InvalidOperationException)
            {
                rejected = true;
            }
            if (!rejected)
                throw new InvalidOperationException("Private upstream validation failed.");
        }

        private static void TestProtocolCompatibility()
        {
            string videoUrl = "https://cdnfhnfile.115cdn.net/video.mp4?token=secret";
            string metadata = "{\"version\":2,\"userAgent\":\"SelfTest-UA\",\"authCookie\":{\"name\":\"SelfTestAuth\",\"value\":\"secret\"}}";
            string protocolUrl = "master115-potplayer://play?url=" + EncodeBase64Url(videoUrl) + "&meta=" + EncodeBase64Url(metadata);
            PlaybackRequest current = PlaybackRequest.Parse(protocolUrl);
            Assert(current.UsesProxy && current.UserAgent == "SelfTest-UA" && current.AuthCookie.value == "secret", "Version 2 protocol parsing failed.");
            PlaybackRequest legacy = PlaybackRequest.Parse("master115-potplayer://play?url=" + EncodeBase64Url(videoUrl));
            Assert(!legacy.UsesProxy && legacy.VideoUri.AbsoluteUri == videoUrl, "Legacy protocol parsing failed.");
        }

        private static string EncodeBase64Url(string value)
        {
            return Convert.ToBase64String(Encoding.UTF8.GetBytes(value)).TrimEnd('=').Replace('+', '-').Replace('/', '_');
        }

        private static void TestProxyFramingAndRanges()
        {
            using (FakeUpstream upstream = new FakeUpstream("/media"))
            using (ProxyServer proxy = CreateTestProxy(upstream.MediaUri, "secret"))
            {
                proxy.Start();
                Task run = Task.Factory.StartNew(proxy.Run);
                RawResponse full = Send(proxy, "GET", null);
                Assert(full.Status == 200 && full.Body == "ABCDEFGHIJ" && full.Headers.ContainsKey("last-modified"), "200 response forwarding failed.");
                RawResponse range = Send(proxy, "GET", "bytes=2-4");
                Assert(range.Status == 206 && range.Body == "CDE" && range.Headers["content-range"] == "bytes 2-4/10", "206 Range forwarding failed.");
                RawResponse head = Send(proxy, "HEAD", null);
                Assert(head.Status == 200 && head.Body.Length == 0 && head.Headers["content-length"] == "10", "HEAD forwarding failed.");
                RawResponse invalidRange = Send(proxy, "GET", "bytes=999-");
                Assert(invalidRange.Status == 416 && invalidRange.Headers["content-range"] == "bytes */10", "416 forwarding failed.");
                Task<RawResponse> first = Task.Factory.StartNew(delegate { return Send(proxy, "GET", "bytes=2-4"); });
                Task<RawResponse> second = Task.Factory.StartNew(delegate { return Send(proxy, "GET", "bytes=5-7"); });
                Task.WaitAll(first, second);
                Assert(first.Result.Body == "CDE" && second.Result.Body == "FGH", "Concurrent Range forwarding failed.");
                RawResponse invalidMethod = Send(proxy, "POST", null);
                Assert(invalidMethod.Status == 400, "Invalid method validation failed.");
                proxy.Stop();
                Assert(run.Wait(5000), "Proxy lifecycle shutdown failed.");
            }
        }

        private static void TestRejectedCredentials()
        {
            using (FakeUpstream upstream = new FakeUpstream("/media"))
            {
                upstream.RejectCredentials = true;
                using (ProxyServer proxy = CreateTestProxy(upstream.MediaUri, "wrong"))
                {
                    bool rejected = false;
                    try
                    {
                        proxy.Start();
                    }
                    catch (InvalidOperationException)
                    {
                        rejected = true;
                    }
                    Assert(rejected, "403 probe validation failed.");
                }
            }
        }

        private static void TestUpstreamTimeout()
        {
            using (FakeUpstream upstream = new FakeUpstream("/slow"))
            {
                upstream.DelayMilliseconds = 1500;
                using (ProxyServer proxy = CreateTestProxy(upstream.MediaUri, "secret"))
                {
                    bool timedOut = false;
                    try
                    {
                        proxy.Start();
                    }
                    catch (WebException)
                    {
                        timedOut = true;
                    }
                    Assert(timedOut, "Upstream timeout handling failed.");
                }
            }
        }

        private static void TestCrossOriginCookieStripping()
        {
            using (FakeUpstream target = new FakeUpstream("/target"))
            using (FakeUpstream redirect = new FakeUpstream("/redirect"))
            {
                redirect.RedirectTarget = target.MediaUri;
                using (ProxyServer proxy = CreateTestProxy(redirect.MediaUri, "secret"))
                {
                    bool rejected = false;
                    try
                    {
                        proxy.Start();
                    }
                    catch (InvalidOperationException)
                    {
                        rejected = true;
                    }
                    Assert(rejected && !target.SawCookie, "Cross-origin Cookie stripping failed.");
                }
            }
        }

        private static ProxyServer CreateTestProxy(Uri uri, string cookieValue)
        {
            PlaybackRequest request = PlaybackRequest.CreateForTest(uri, "SelfTest-UA", new AuthCookie { name = "SelfTestAuth", value = cookieValue });
            return new ProxyServer(request, true, TimeSpan.FromSeconds(2), TimeSpan.FromSeconds(10), 500);
        }

        private static RawResponse Send(ProxyServer proxy, string method, string range)
        {
            using (TcpClient client = new TcpClient())
            {
                client.ReceiveTimeout = 5000;
                client.SendTimeout = 5000;
                client.Connect(IPAddress.Loopback, proxy.Port);
                using (NetworkStream stream = client.GetStream())
                {
                    StringBuilder request = new StringBuilder();
                    request.Append(method).Append(' ').Append(new Uri(proxy.LocalUrl).AbsolutePath).Append(" HTTP/1.1\r\n");
                    request.Append("Host: 127.0.0.1:").Append(proxy.Port).Append("\r\n");
                    if (range != null)
                        request.Append("Range: ").Append(range).Append("\r\n");
                    request.Append("Connection: close\r\n\r\n");
                    byte[] bytes = Encoding.ASCII.GetBytes(request.ToString());
                    stream.Write(bytes, 0, bytes.Length);
                    MemoryStream output = new MemoryStream();
                    byte[] buffer = new byte[4096];
                    while (true)
                    {
                        int read = stream.Read(buffer, 0, buffer.Length);
                        if (read <= 0)
                            break;
                        output.Write(buffer, 0, read);
                    }
                    return RawResponse.Parse(output.ToArray());
                }
            }
        }

        private static void Assert(bool condition, string message)
        {
            if (!condition)
                throw new InvalidOperationException(message);
        }

        private sealed class RawResponse
        {
            public int Status { get; private set; }
            public IDictionary<string, string> Headers { get; private set; }
            public string Body { get; private set; }

            public static RawResponse Parse(byte[] bytes)
            {
                string text = Encoding.UTF8.GetString(bytes);
                int separator = text.IndexOf("\r\n\r\n", StringComparison.Ordinal);
                if (separator < 0)
                    throw new InvalidOperationException("Invalid proxy response framing.");
                string[] lines = text.Substring(0, separator).Split(new[] { "\r\n" }, StringSplitOptions.None);
                string[] status = lines[0].Split(' ');
                Dictionary<string, string> headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                for (int index = 1; index < lines.Length; index++)
                {
                    int colon = lines[index].IndexOf(':');
                    headers[lines[index].Substring(0, colon).Trim()] = lines[index].Substring(colon + 1).Trim();
                }
                return new RawResponse
                {
                    Status = Int32.Parse(status[1], CultureInfo.InvariantCulture),
                    Headers = headers,
                    Body = text.Substring(separator + 4)
                };
            }
        }
    }

    internal static class Program
    {
        [STAThread]
        private static int Main(string[] args)
        {
            if (args.Length == 1 && args[0] == "--self-test")
                return SelfTest.Run();

            try
            {
                if (args.Length != 1)
                    throw new InvalidOperationException("A single playback request is required.");
                PlaybackRequest playback = PlaybackRequest.Parse(args[0]);
                string playerPath = PlayerLauncher.GetPlayerPath();
                if (!playback.UsesProxy)
                {
                    PlayerLauncher.Start(playerPath, playback.VideoUri.AbsoluteUri);
                    return 0;
                }

                using (ProxyServer proxy = new ProxyServer(
                    playback,
                    false,
                    TimeSpan.FromMinutes(30),
                    TimeSpan.FromHours(12),
                    15000))
                {
                    proxy.Start();
                    using (Process player = PlayerLauncher.Start(playerPath, proxy.LocalUrl))
                    {
                        player.EnableRaisingEvents = true;
                        player.Exited += delegate { proxy.NotifyPlayerExited(); };
                        if (player.HasExited)
                            proxy.NotifyPlayerExited();
                        proxy.Run();
                    }
                }
                return 0;
            }
            catch (Exception exception)
            {
                MessageBox.Show(
                    "Unable to open PotPlayer. " + GetSafeErrorMessage(exception),
                    "115Kit PotPlayer Handler",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                return 1;
            }
        }

        private static string GetSafeErrorMessage(Exception exception)
        {
            InvalidOperationException validationError = exception as InvalidOperationException;
            if (validationError != null)
                return validationError.Message;
            if (exception is WebException || exception is SocketException)
                return "The 115 video server could not be reached. Open the video again from the file list.";
            return "The handler encountered an unexpected error. Run Install.cmd again or return to the file list.";
        }
    }
}
