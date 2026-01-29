/**
 * Paystack payment integration service
 * Handles payment initialization and verification
 */

export interface PaystackConfig {
  secretKey: string;
  publicKey: string;
  baseUrl?: string;
}

export interface InitializePaymentRequest {
  email: string;
  amount: number; // Amount in kobo (NGN * 100)
  reference?: string;
  metadata?: Record<string, any>;
  callback_url?: string;
}

export interface InitializePaymentResponse {
  status: boolean;
  message: string;
  data: {
    authorization_url: string;
    access_code: string;
    reference: string;
  };
}

export interface VerifyPaymentResponse {
  status: boolean;
  message: string;
  data: {
    amount: number;
    currency: string;
    status: string;
    reference: string;
    customer: {
      email: string;
    };
    metadata?: Record<string, any>;
  };
}

export class PaystackService {
  private secretKey: string;
  private publicKey: string;
  private baseUrl: string;

  constructor(config: PaystackConfig) {
    this.secretKey = config.secretKey;
    this.publicKey = config.publicKey;
    this.baseUrl = config.baseUrl || "https://api.paystack.co";
  }

  /**
   * Initialize a payment transaction
   */
  async initializePayment(request: InitializePaymentRequest): Promise<InitializePaymentResponse> {
    const url = `${this.baseUrl}/transaction/initialize`;
    
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${this.secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: request.email,
        amount: request.amount, // Amount in kobo
        reference: request.reference,
        metadata: request.metadata,
        callback_url: request.callback_url,
      }),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: "Payment initialization failed" }));
      throw new Error(error.message || "Payment initialization failed");
    }

    return await response.json();
  }

  /**
   * Verify a payment transaction
   */
  async verifyPayment(reference: string): Promise<VerifyPaymentResponse> {
    const url = `${this.baseUrl}/transaction/verify/${reference}`;
    
    const response = await fetch(url, {
      method: "GET",
      headers: {
        "Authorization": `Bearer ${this.secretKey}`,
      },
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: "Payment verification failed" }));
      throw new Error(error.message || "Payment verification failed");
    }

    return await response.json();
  }

  /**
   * Convert NGN to kobo (Paystack uses kobo)
   */
  ngnToKobo(amount: number): number {
    return Math.round(amount * 100);
  }

  /**
   * Convert kobo to NGN
   */
  koboToNgn(amount: number): number {
    return amount / 100;
  }

  /**
   * Get public key for client-side use
   */
  getPublicKey(): string {
    return this.publicKey;
  }
}

