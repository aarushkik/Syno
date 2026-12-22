import { getProvider } from "@/lib/providers";
import { describeProvider } from "../conformance";

// Tests whichever provider the website is set to use. With a real one, this uses 2 real messages.
describeProvider("The website's provider", getProvider);
